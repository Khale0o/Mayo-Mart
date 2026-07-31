import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import { AssignmentService } from './assignment.service';
import { DispatchQueueService } from './dispatch-queue.service';
import type { OfferRejectionReason } from './dispatch.dto';

interface RunnerOfferResponse {
  id: string;
  status: string;
  expiresAt: Date;
  distanceEstimateMeters: number;
  metricSource: string;
  stopCount: number;
  tasks: { taskType: string; title: string }[];
}

@Injectable()
export class RunnerOffersService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly assignments: AssignmentService,
    private readonly queue: DispatchQueueService,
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

  public async activeOrder(userId: string): Promise<unknown> {
    const runnerId = await this.runnerId(userId);
    const assignment = await this.prisma.orderAssignment.findFirst({
      where: { runnerId, status: 'ACTIVE' },
      select: {
        id: true,
        assignedAt: true,
        assignmentSource: true,
        order: {
          select: {
            id: true,
            status: true,
            stops: {
              orderBy: { sequence: 'asc' },
              select: { sequence: true, taskType: true, title: true, status: true },
            },
          },
        },
      },
    });
    if (!assignment) throw new NotFoundException('Active order not found');
    return assignment;
  }

  private async runnerId(userId: string): Promise<string> {
    const runner = await this.prisma.runnerProfile.findUniqueOrThrow({
      where: { userId },
      select: { id: true },
    });
    return runner.id;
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
