import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { OperationalRedisService } from '../operations/operational-redis.service';
import { OrderStateService } from '../orders/order-state.service';

@Injectable()
export class AssignmentService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly redis: OperationalRedisService,
    private readonly states: OrderStateService,
  ) {}

  public async accept(userId: string, offerId: string): Promise<{ assignmentId: string }> {
    const offer = await this.prisma.dispatchOffer.findFirst({
      where: { id: offerId, runner: { userId } },
      select: {
        id: true,
        runnerId: true,
        orderId: true,
        dispatchRunId: true,
        expiresAt: true,
        status: true,
      },
    });
    if (!offer) throw new NotFoundException('Offer not found');
    if (offer.status === 'ACCEPTED') {
      const assignment = await this.prisma.orderAssignment.findUnique({
        where: { acceptedOfferId: offer.id },
      });
      if (assignment) return { assignmentId: assignment.id };
    }
    if (offer.status !== 'OFFERED') throw new ConflictException('Offer is not active');
    if (offer.expiresAt <= new Date()) {
      await this.prisma.dispatchOffer.updateMany({
        where: { id: offer.id, status: 'OFFERED' },
        data: { status: 'EXPIRED', respondedAt: new Date() },
      });
      throw new ConflictException('Offer expired');
    }
    await this.assertRunnerEligible(offer.runnerId);
    try {
      const assignment = await this.prisma.$transaction(
        async (tx) => {
          const current = await tx.dispatchOffer.findUniqueOrThrow({ where: { id: offer.id } });
          if (current.status !== 'OFFERED' || current.expiresAt <= new Date()) {
            throw new ConflictException('Offer is no longer active');
          }
          const order = await tx.order.findUniqueOrThrow({ where: { id: current.orderId } });
          const run = await tx.dispatchRun.findUniqueOrThrow({
            where: { id: current.dispatchRunId },
          });
          if (
            order.status !== 'SEARCHING_FOR_RUNNER' ||
            order.paymentStatus !== 'PAID' ||
            run.status !== 'SEARCHING'
          ) {
            throw new ConflictException('Order is no longer assignable');
          }
          const runnerChanged = await tx.runnerProfile.updateMany({
            where: {
              id: current.runnerId,
              approvalStatus: 'APPROVED',
              availabilityStatus: 'ONLINE',
              user: { status: 'ACTIVE', role: 'RUNNER' },
              vehicles: { some: { status: 'ACTIVE' } },
              assignments: { none: { status: 'ACTIVE' } },
            },
            data: { availabilityStatus: 'BUSY' },
          });
          if (runnerChanged.count !== 1)
            throw new ConflictException('Runner is no longer eligible');
          const accepted = await tx.dispatchOffer.updateMany({
            where: { id: current.id, status: 'OFFERED' },
            data: { status: 'ACCEPTED', respondedAt: new Date() },
          });
          if (accepted.count !== 1) throw new ConflictException('Offer changed concurrently');
          const created = await tx.orderAssignment.create({
            data: {
              orderId: current.orderId,
              runnerId: current.runnerId,
              dispatchRunId: current.dispatchRunId,
              acceptedOfferId: current.id,
              assignmentSource: 'AUTOMATIC',
            },
          });
          await tx.dispatchOffer.updateMany({
            where: {
              dispatchRunId: current.dispatchRunId,
              status: 'OFFERED',
              id: { not: current.id },
            },
            data: { status: 'CANCELLED', respondedAt: new Date() },
          });
          await tx.dispatchRun.update({
            where: { id: current.dispatchRunId },
            data: { status: 'ASSIGNED', completedAt: new Date(), nextAttemptAt: null },
          });
          await tx.order.update({ where: { id: order.id }, data: { runnerId: current.runnerId } });
          await this.states.transition(tx, order.id, 'SEARCHING_FOR_RUNNER', 'ASSIGNED', userId);
          await tx.auditLog.create({
            data: {
              actorUserId: userId,
              action: 'order.assignment.automatic',
              entityType: 'OrderAssignment',
              entityId: created.id,
              afterData: { orderId: order.id, runnerId: current.runnerId },
            },
          });
          return created;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return { assignmentId: assignment.id };
    } catch (error) {
      if (this.isConflict(error))
        throw new ConflictException('Assignment conflicted with another request');
      throw error;
    }
  }

  public async manual(
    actorUserId: string,
    orderId: string,
    runnerId: string,
  ): Promise<{ assignmentId: string }> {
    await this.assertRunnerEligible(runnerId);
    try {
      const assignment = await this.prisma.$transaction(
        async (tx) => {
          const order = await tx.order.findUnique({ where: { id: orderId } });
          if (!order || order.status !== 'SEARCHING_FOR_RUNNER' || order.paymentStatus !== 'PAID') {
            throw new ConflictException('Order is not eligible for assignment');
          }
          const run = await tx.dispatchRun.findFirst({
            where: { orderId, status: { in: ['SEARCHING', 'MANUAL_REVIEW'] } },
            orderBy: { createdAt: 'desc' },
          });
          if (!run) throw new ConflictException('Active dispatch run not found');
          const runnerChanged = await tx.runnerProfile.updateMany({
            where: {
              id: runnerId,
              approvalStatus: 'APPROVED',
              availabilityStatus: 'ONLINE',
              user: { status: 'ACTIVE', role: 'RUNNER' },
              vehicles: { some: { status: 'ACTIVE' } },
              assignments: { none: { status: 'ACTIVE' } },
            },
            data: { availabilityStatus: 'BUSY' },
          });
          if (runnerChanged.count !== 1)
            throw new ConflictException('Runner is no longer eligible');
          const created = await tx.orderAssignment.create({
            data: {
              orderId,
              runnerId,
              dispatchRunId: run.id,
              assignmentSource: 'MANUAL',
              assignedByUserId: actorUserId,
            },
          });
          await tx.dispatchOffer.updateMany({
            where: { dispatchRunId: run.id, status: 'OFFERED' },
            data: { status: 'CANCELLED', respondedAt: new Date() },
          });
          await tx.dispatchRun.update({
            where: { id: run.id },
            data: { status: 'ASSIGNED', completedAt: new Date(), nextAttemptAt: null },
          });
          await tx.order.update({ where: { id: orderId }, data: { runnerId } });
          await this.states.transition(
            tx,
            orderId,
            'SEARCHING_FOR_RUNNER',
            'ASSIGNED',
            actorUserId,
          );
          await tx.auditLog.create({
            data: {
              actorUserId,
              action: 'order.assignment.manual',
              entityType: 'OrderAssignment',
              entityId: created.id,
              afterData: { orderId, runnerId },
            },
          });
          return created;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return { assignmentId: assignment.id };
    } catch (error) {
      if (this.isConflict(error))
        throw new ConflictException('Assignment conflicted with another request');
      throw error;
    }
  }

  private async assertRunnerEligible(runnerId: string): Promise<void> {
    if (!(await this.redis.getPresence(runnerId))) {
      throw new ConflictException('Runner presence is not fresh');
    }
    const runner = await this.prisma.runnerProfile.findFirst({
      where: {
        id: runnerId,
        approvalStatus: 'APPROVED',
        availabilityStatus: 'ONLINE',
        user: { status: 'ACTIVE', role: 'RUNNER' },
        vehicles: { some: { status: 'ACTIVE' } },
        assignments: { none: { status: 'ACTIVE' } },
      },
      select: { id: true },
    });
    if (!runner) throw new ConflictException('Runner is not eligible');
  }

  private isConflict(error: unknown): boolean {
    if (error instanceof ConflictException) return false;
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (['P2002', 'P2034'].includes(error.code)) return true;
      if (error.code === 'P2039' && this.isDatabaseConflict(error.meta)) return true;
    }
    return this.isDatabaseConflict(error);
  }

  private isDatabaseConflict(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    if ('driverAdapterError' in error && this.isDatabaseConflict(error.driverAdapterError)) {
      return true;
    }
    if (!('cause' in error)) return false;
    const cause = error.cause;
    return Boolean(
      cause &&
      typeof cause === 'object' &&
      (('originalCode' in cause && ['40001', '40P01'].includes(String(cause.originalCode))) ||
        ('kind' in cause && cause.kind === 'TransactionWriteConflict') ||
        this.isDatabaseConflict(cause)),
    );
  }
}
