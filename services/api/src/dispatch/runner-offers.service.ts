import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import type { ExecutionOrderState, ExecutionStateResult } from '../orders/execution-state.service';
import { ExecutionStateService } from '../orders/execution-state.service';
import { AssignmentService } from './assignment.service';
import { DispatchQueueService } from './dispatch-queue.service';
import type { OfferRejectionReason } from './dispatch.dto';
import { RunnerPresenceService } from './runner-presence.service';

interface RunnerOfferResponse {
  id: string;
  status: string;
  expiresAt: Date;
  distanceEstimateMeters: number;
  metricSource: string;
  stopCount: number;
  tasks: { taskType: string; title: string }[];
}

const activeAssignmentSelect = {
  id: true,
  runnerId: true,
  status: true,
  assignedAt: true,
  releasedAt: true,
  releaseReason: true,
  assignmentSource: true,
  order: {
    select: {
      id: true,
      runnerId: true,
      status: true,
      executionStartedAt: true,
      completedAt: true,
      stops: {
        orderBy: { sequence: 'asc' as const },
        select: {
          id: true,
          sequence: true,
          taskType: true,
          title: true,
          status: true,
          arrivedAt: true,
          completedAt: true,
        },
      },
    },
  },
} as const satisfies Prisma.OrderAssignmentSelect;

type ActiveAssignment = Prisma.OrderAssignmentGetPayload<{
  select: typeof activeAssignmentSelect;
}>;

interface ActiveOrderResponse {
  id: string;
  status: string;
  assignedAt: Date;
  releasedAt: Date | null;
  releaseReason: string | null;
  assignmentSource: string;
  order: {
    id: string;
    status: string;
    executionStartedAt: Date | null;
    completedAt: Date | null;
    stops: Array<{
      id: string;
      sequence: number;
      taskType: string;
      title: string;
      status: string;
      arrivedAt: Date | null;
      completedAt: Date | null;
    }>;
  };
  nextAction:
    | { type: 'START_ORDER' }
    | { type: 'ARRIVE_STOP' | 'COMPLETE_STOP'; stopId: string }
    | { type: 'COMPLETE_ORDER' }
    | { type: 'NONE' };
}

class ConcurrentExecutionChangeError extends Error {}

@Injectable()
export class RunnerOffersService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly assignments: AssignmentService,
    private readonly queue: DispatchQueueService,
    private readonly execution: ExecutionStateService,
    private readonly presence: RunnerPresenceService,
  ) {}

  public async list(userId: string): Promise<RunnerOfferResponse[]> {
    const runnerId = await this.runnerId(userId);
    const offers = await this.prisma.dispatchOffer.findMany({
      where: { runnerId, status: 'OFFERED', expiresAt: { gt: new Date() } },
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
      include: {
        order: {
          select: {
            stops: {
              orderBy: { sequence: 'asc' },
              select: { taskType: true, title: true },
            },
          },
        },
      },
    });
    return offers.map((offer) => this.response(offer));
  }

  public async get(userId: string, offerId: string): Promise<RunnerOfferResponse> {
    const runnerId = await this.runnerId(userId);
    const offer = await this.prisma.dispatchOffer.findFirst({
      where: { id: offerId, runnerId },
      include: {
        order: {
          select: {
            stops: {
              orderBy: { sequence: 'asc' },
              select: { taskType: true, title: true },
            },
          },
        },
      },
    });
    if (!offer) throw new NotFoundException('Offer not found');
    return this.response(offer);
  }

  public accept(userId: string, offerId: string): Promise<{ assignmentId: string }> {
    return this.assignments.accept(userId, offerId);
  }

  public async reject(
    userId: string,
    offerId: string,
    reasonCode: OfferRejectionReason,
  ): Promise<{ status: string }> {
    const runnerId = await this.runnerId(userId);
    const offer = await this.prisma.dispatchOffer.findFirst({
      where: { id: offerId, runnerId },
      include: { dispatchRun: { select: { currentRound: true } } },
    });
    if (!offer) throw new NotFoundException('Offer not found');
    if (offer.status === 'REJECTED') return { status: 'REJECTED' };
    if (offer.status !== 'OFFERED') throw new ConflictException('Offer is not active');
    const changed = await this.prisma.dispatchOffer.updateMany({
      where: { id: offer.id, status: 'OFFERED' },
      data: { status: 'REJECTED', respondedAt: new Date(), rejectionReasonCode: reasonCode },
    });
    if (changed.count !== 1) throw new ConflictException('Offer changed concurrently');
    const remaining = await this.prisma.dispatchOffer.count({
      where: {
        dispatchRunId: offer.dispatchRunId,
        round: offer.round,
        status: 'OFFERED',
        expiresAt: { gt: new Date() },
      },
    });
    if (remaining === 0) {
      await this.queue.enqueueEvaluation(offer.dispatchRunId, offer.dispatchRun.currentRound + 1);
    }
    return { status: 'REJECTED' };
  }

  public async activeOrder(userId: string): Promise<ActiveOrderResponse> {
    const runnerId = await this.runnerId(userId);
    const assignment = await this.prisma.orderAssignment.findFirst({
      where: { runnerId, status: 'ACTIVE' },
      select: activeAssignmentSelect,
    });
    return this.activeOrderResponse(this.assertOwnedAssignment(assignment));
  }

  public startActiveOrder(userId: string): Promise<ActiveOrderResponse> {
    return this.mutateActiveOrder(userId, (state, now) => this.execution.startOrder(state, now));
  }

  public arriveAtStop(userId: string, stopId: string): Promise<ActiveOrderResponse> {
    return this.mutateActiveOrder(userId, (state, now) => {
      this.assertStopExists(state, stopId);
      return this.execution.arriveAtStop(state, stopId, now);
    });
  }

  public completeStop(userId: string, stopId: string): Promise<ActiveOrderResponse> {
    return this.mutateActiveOrder(userId, (state, now) => {
      this.assertStopExists(state, stopId);
      return this.execution.completeStop(state, stopId, now);
    });
  }

  public completeActiveOrder(userId: string): Promise<ActiveOrderResponse> {
    return this.mutateActiveOrder(
      userId,
      (state, now) => this.execution.completeOrder(state, now),
      true,
    );
  }

  private async runnerId(userId: string): Promise<string> {
    const runner = await this.prisma.runnerProfile.findUniqueOrThrow({
      where: { userId },
      select: { id: true },
    });
    return runner.id;
  }

  private async mutateActiveOrder(
    userId: string,
    transition: (state: ExecutionOrderState, now: Date) => ExecutionStateResult,
    allowReleasedCompletionReplay = false,
  ): Promise<ActiveOrderResponse> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            let assignment = await tx.orderAssignment.findFirst({
              where: { runner: { userId }, status: 'ACTIVE' },
              select: activeAssignmentSelect,
            });
            if (!assignment && allowReleasedCompletionReplay) {
              assignment = await tx.orderAssignment.findFirst({
                where: {
                  runner: { userId },
                  status: 'RELEASED',
                  releaseReason: 'ORDER_COMPLETED',
                  order: { status: 'COMPLETED' },
                },
                orderBy: { releasedAt: 'desc' },
                select: activeAssignmentSelect,
              });
            }
            assignment = this.assertOwnedAssignment(assignment);
            const result = transition(this.executionState(assignment), new Date());
            const change = result.history[0];
            if (change?.aggregate === 'ORDER') {
              const changed = await tx.order.updateMany({
                where: {
                  id: assignment.order.id,
                  runnerId: assignment.runnerId,
                  status: change.previousStatus,
                },
                data: {
                  status: change.newStatus,
                  ...(change.newStatus === 'IN_PROGRESS'
                    ? { executionStartedAt: change.occurredAt }
                    : {}),
                  ...(change.newStatus === 'COMPLETED' ? { completedAt: change.occurredAt } : {}),
                },
              });
              if (changed.count !== 1) throw new ConcurrentExecutionChangeError();
              await tx.orderStatusHistory.create({
                data: {
                  orderId: assignment.order.id,
                  previousStatus: change.previousStatus,
                  newStatus: change.newStatus,
                  actorUserId: userId,
                },
              });
              if (change.newStatus === 'COMPLETED') {
                const freshPresence = await this.presence.freshPresence(assignment.runnerId);
                const released = await tx.orderAssignment.updateMany({
                  where: {
                    id: assignment.id,
                    orderId: assignment.order.id,
                    runnerId: assignment.runnerId,
                    status: 'ACTIVE',
                  },
                  data: {
                    status: 'RELEASED',
                    releasedAt: change.occurredAt,
                    releaseReason: 'ORDER_COMPLETED',
                  },
                });
                if (released.count !== 1) throw new ConcurrentExecutionChangeError();
                const available = freshPresence
                  ? await tx.runnerProfile.updateMany({
                      where: {
                        id: assignment.runnerId,
                        availabilityStatus: 'BUSY',
                        approvalStatus: 'APPROVED',
                        user: { status: 'ACTIVE', role: 'RUNNER' },
                        vehicles: { some: { status: 'ACTIVE' } },
                        assignments: { none: { status: 'ACTIVE' } },
                        currentServiceZone: { status: 'ACTIVE' },
                      },
                      data: {
                        availabilityStatus: 'ONLINE',
                        currentServiceZoneId: freshPresence.serviceZoneId,
                      },
                    })
                  : { count: 0 };
                if (available.count !== 1) {
                  const offline = await tx.runnerProfile.updateMany({
                    where: {
                      id: assignment.runnerId,
                      availabilityStatus: 'BUSY',
                      assignments: { none: { status: 'ACTIVE' } },
                    },
                    data: { availabilityStatus: 'OFFLINE', currentServiceZoneId: null },
                  });
                  if (offline.count !== 1) throw new ConcurrentExecutionChangeError();
                }
              }
            } else if (change?.aggregate === 'STOP') {
              const changed = await tx.orderStop.updateMany({
                where: {
                  id: change.stopId,
                  orderId: assignment.order.id,
                  status: change.previousStatus,
                },
                data: {
                  status: change.newStatus,
                  ...(change.newStatus === 'ARRIVED' ? { arrivedAt: change.occurredAt } : {}),
                  ...(change.newStatus === 'COMPLETED' ? { completedAt: change.occurredAt } : {}),
                },
              });
              if (changed.count !== 1) throw new ConcurrentExecutionChangeError();
              await tx.stopStatusHistory.create({
                data: {
                  stopId: change.stopId,
                  previousStatus: change.previousStatus,
                  newStatus: change.newStatus,
                  actorUserId: userId,
                },
              });
            }
            const current = await tx.orderAssignment.findFirst({
              where: { id: assignment.id, runnerId: assignment.runnerId },
              select: activeAssignmentSelect,
            });
            return this.activeOrderResponse(this.assertOwnedAssignment(current));
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (
          error instanceof ConcurrentExecutionChangeError ||
          this.isSerializationConflict(error)
        ) {
          if (attempt < 2) continue;
          throw new ConflictException('Order execution changed concurrently');
        }
        throw error;
      }
    }
    throw new ConflictException('Order execution changed concurrently');
  }

  private assertOwnedAssignment(assignment: ActiveAssignment | null): ActiveAssignment {
    if (!assignment || assignment.order.runnerId !== assignment.runnerId) {
      throw new NotFoundException('Active order not found');
    }
    return assignment;
  }

  private assertStopExists(state: ExecutionOrderState, stopId: string): void {
    if (!state.stops.some((stop) => stop.id === stopId)) {
      throw new NotFoundException('Stop not found');
    }
  }

  private executionState(assignment: ActiveAssignment): ExecutionOrderState {
    return {
      status: assignment.order.status,
      hasActiveAssignment: assignment.status === 'ACTIVE',
      executionStartedAt: assignment.order.executionStartedAt,
      completedAt: assignment.order.completedAt,
      stops: assignment.order.stops.map((stop) => ({
        id: stop.id,
        sequence: stop.sequence,
        status: stop.status,
        arrivedAt: stop.arrivedAt,
        completedAt: stop.completedAt,
      })),
    };
  }

  private activeOrderResponse(assignment: ActiveAssignment): ActiveOrderResponse {
    const order = assignment.order;
    const currentStop = order.stops.find((stop) => stop.status !== 'COMPLETED');
    const nextAction: ActiveOrderResponse['nextAction'] =
      order.status === 'ASSIGNED'
        ? { type: 'START_ORDER' }
        : order.status === 'IN_PROGRESS' && currentStop?.status === 'PENDING'
          ? { type: 'ARRIVE_STOP', stopId: currentStop.id }
          : order.status === 'IN_PROGRESS' && currentStop?.status === 'ARRIVED'
            ? { type: 'COMPLETE_STOP', stopId: currentStop.id }
            : order.status === 'IN_PROGRESS' && !currentStop
              ? { type: 'COMPLETE_ORDER' }
              : { type: 'NONE' };
    return {
      id: assignment.id,
      status: assignment.status,
      assignedAt: assignment.assignedAt,
      releasedAt: assignment.releasedAt,
      releaseReason: assignment.releaseReason,
      assignmentSource: assignment.assignmentSource,
      order: {
        id: order.id,
        status: order.status,
        executionStartedAt: order.executionStartedAt,
        completedAt: order.completedAt,
        stops: order.stops.map((stop) => ({
          id: stop.id,
          sequence: stop.sequence,
          taskType: stop.taskType,
          title: stop.title,
          status: stop.status,
          arrivedAt: stop.arrivedAt,
          completedAt: stop.completedAt,
        })),
      },
      nextAction,
    };
  }

  private isSerializationConflict(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
  }

  private response(offer: {
    id: string;
    expiresAt: Date;
    distanceEstimateMeters: number;
    metricSource: string;
    status: string;
    order: { stops: { taskType: string; title: string }[] };
  }): RunnerOfferResponse {
    return {
      id: offer.id,
      status: offer.status,
      expiresAt: offer.expiresAt,
      distanceEstimateMeters: offer.distanceEstimateMeters,
      metricSource: offer.metricSource,
      stopCount: offer.order.stops.length,
      tasks: offer.order.stops.map((stop) => ({
        taskType: stop.taskType,
        title: stop.title,
      })),
    };
  }
}
