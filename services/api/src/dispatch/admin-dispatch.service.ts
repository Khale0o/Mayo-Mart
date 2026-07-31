import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import { AssignmentService } from './assignment.service';
import { DispatchQueueService } from './dispatch-queue.service';

@Injectable()
export class AdminDispatchService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly assignments: AssignmentService,
    private readonly queue: DispatchQueueService,
  ) {}

  public async list(status?: 'SEARCHING' | 'MANUAL_REVIEW' | 'ASSIGNED'): Promise<unknown> {
    return this.prisma.dispatchRun.findMany({
      where: status ? { status } : { status: { in: ['SEARCHING', 'MANUAL_REVIEW', 'ASSIGNED'] } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        orderId: true,
        status: true,
        currentRound: true,
        nextAttemptAt: true,
        startedAt: true,
        completedAt: true,
        _count: { select: { offers: true, assignments: true } },
      },
    });
  }

  public async detail(orderId: string): Promise<unknown> {
    const run = await this.prisma.dispatchRun.findFirst({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderId: true,
        status: true,
        currentRound: true,
        nextAttemptAt: true,
        failureCode: true,
        order: {
          select: {
            status: true,
            executionStartedAt: true,
            completedAt: true,
            stops: {
              orderBy: { sequence: 'asc' },
              select: {
                id: true,
                sequence: true,
                status: true,
                arrivedAt: true,
                completedAt: true,
              },
            },
            runner: {
              select: {
                id: true,
                fullName: true,
                availabilityStatus: true,
              },
            },
          },
        },
        offers: {
          orderBy: [{ round: 'asc' }, { offeredAt: 'asc' }],
          select: {
            id: true,
            runnerId: true,
            round: true,
            status: true,
            distanceEstimateMeters: true,
            metricSource: true,
            offeredAt: true,
            expiresAt: true,
          },
        },
        assignments: {
          orderBy: { assignedAt: 'asc' },
          select: {
            id: true,
            runnerId: true,
            assignmentSource: true,
            status: true,
            assignedAt: true,
            releasedAt: true,
            releaseReason: true,
            runner: {
              select: {
                id: true,
                fullName: true,
                availabilityStatus: true,
              },
            },
          },
        },
      },
    });
    if (!run) throw new NotFoundException('Dispatch order not found');
    return { ...run, operationalState: run.order.status };
  }

  public async retry(actorUserId: string, orderId: string): Promise<unknown> {
    const newRun = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order || order.status !== 'SEARCHING_FOR_RUNNER' || order.paymentStatus !== 'PAID') {
        throw new ConflictException('Order is not eligible for dispatch retry');
      }
      const activeAssignment = await tx.orderAssignment.findFirst({
        where: { orderId, status: 'ACTIVE' },
      });
      if (activeAssignment) throw new ConflictException('Order is already assigned');
      await tx.dispatchRun.updateMany({
        where: { orderId, status: { in: ['PENDING', 'SEARCHING', 'MANUAL_REVIEW'] } },
        data: { status: 'CANCELLED', completedAt: new Date(), failureCode: 'MANUAL_RETRY' },
      });
      const created = await tx.dispatchRun.create({ data: { orderId } });
      await tx.auditLog.create({
        data: {
          actorUserId,
          action: 'dispatch.manual_retry',
          entityType: 'DispatchRun',
          entityId: created.id,
          afterData: { orderId },
        },
      });
      return created;
    });
    await this.queue.enqueueStart(orderId, newRun.id);
    return { dispatchRunId: newRun.id, status: newRun.status };
  }

  public manualAssign(
    actorUserId: string,
    orderId: string,
    runnerId: string,
  ): Promise<{ assignmentId: string }> {
    return this.assignments.manual(actorUserId, orderId, runnerId);
  }
}
