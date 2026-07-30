import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import type { Prisma, RunnerProfile } from '../generated/prisma/client';
import type { RunnerApprovalStatus } from '../generated/prisma/enums';
import type { CreateRunnerApplicationDto, UpdateRunnerApplicationDto } from './runner.dto';
import type { RunnerApplicationResponse } from './runner.types';

const applicationInclude = {
  vehicles: { orderBy: { createdAt: 'asc' as const }, take: 1 },
} as const;

@Injectable()
export class RunnersService {
  public constructor(private readonly prisma: PrismaService) {}

  public async getOwn(userId: string): Promise<RunnerApplicationResponse> {
    const runner = await this.prisma.runnerProfile.findUnique({
      where: { userId },
      include: applicationInclude,
    });
    return this.requireResponse(runner);
  }

  public async create(
    userId: string,
    body: CreateRunnerApplicationDto,
  ): Promise<RunnerApplicationResponse> {
    try {
      const runner = await this.prisma.$transaction(async (tx) => {
        const created = await tx.runnerProfile.create({
          data: {
            userId,
            fullName: body.fullName,
            approvalStatus: 'PENDING',
            availabilityStatus: 'OFFLINE',
            vehicles: {
              create: {
                type: body.vehicleType,
                plateNumber: body.plateNumber,
                maximumWeightKg: body.maximumWeightKg,
              },
            },
          },
          include: applicationInclude,
        });
        await this.audit(tx, userId, 'runner.application.created', created.id, {
          approvalStatus: 'PENDING',
        });
        return created;
      });
      return this.toResponse(runner);
    } catch (error) {
      this.rethrowConflict(error, 'Runner application or plate already exists');
    }
  }

  public async update(
    userId: string,
    body: UpdateRunnerApplicationDto,
  ): Promise<RunnerApplicationResponse> {
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException('At least one application field is required');
    }
    try {
      const runner = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.runnerProfile.findUnique({
          where: { userId },
          include: applicationInclude,
        });
        if (!existing) throw new NotFoundException('Runner application not found');
        if (!['PENDING', 'REJECTED'].includes(existing.approvalStatus)) {
          throw new ConflictException('Runner application cannot be edited in its current state');
        }
        const updated = await tx.runnerProfile.update({
          where: { id: existing.id },
          data: body.fullName !== undefined ? { fullName: body.fullName } : {},
          include: applicationInclude,
        });
        const vehicle = existing.vehicles[0];
        if (!vehicle) throw new ConflictException('Runner application vehicle is missing');
        if (
          body.vehicleType !== undefined ||
          body.plateNumber !== undefined ||
          body.maximumWeightKg !== undefined
        ) {
          await tx.vehicle.update({
            where: { id: vehicle.id },
            data: {
              ...(body.vehicleType !== undefined ? { type: body.vehicleType } : {}),
              ...(body.plateNumber !== undefined ? { plateNumber: body.plateNumber } : {}),
              ...(body.maximumWeightKg !== undefined
                ? { maximumWeightKg: body.maximumWeightKg }
                : {}),
            },
          });
        }
        return tx.runnerProfile.findUniqueOrThrow({
          where: { id: updated.id },
          include: applicationInclude,
        });
      });
      return this.toResponse(runner);
    } catch (error) {
      this.rethrowConflict(error, 'Runner application or plate conflict');
    }
  }

  public async resubmit(userId: string): Promise<RunnerApplicationResponse> {
    const runner = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.runnerProfile.findUnique({ where: { userId } });
      if (!existing) throw new NotFoundException('Runner application not found');
      const changed = await tx.runnerProfile.updateMany({
        where: { id: existing.id, approvalStatus: 'REJECTED' },
        data: {
          approvalStatus: 'PENDING',
          submittedAt: new Date(),
          reviewedAt: null,
          reviewedByUserId: null,
          reviewReason: null,
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Only rejected applications can be resubmitted');
      }
      await this.audit(tx, userId, 'runner.application.resubmitted', existing.id, {
        approvalStatus: 'PENDING',
      });
      return tx.runnerProfile.findUniqueOrThrow({
        where: { id: existing.id },
        include: applicationInclude,
      });
    });
    return this.toResponse(runner);
  }

  public async list(status?: RunnerApprovalStatus): Promise<RunnerApplicationResponse[]> {
    const runners = await this.prisma.runnerProfile.findMany({
      where: status ? { approvalStatus: status } : {},
      include: applicationInclude,
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
    return runners.map((runner) => this.toResponse(runner));
  }

  public async getById(runnerId: string): Promise<RunnerApplicationResponse> {
    const runner = await this.prisma.runnerProfile.findUnique({
      where: { id: runnerId },
      include: applicationInclude,
    });
    return this.requireResponse(runner);
  }

  public async approve(
    runnerId: string,
    reviewerUserId: string,
  ): Promise<RunnerApplicationResponse> {
    return this.reviewTransaction(runnerId, reviewerUserId, async (tx, runner) => {
      const changed = await tx.runnerProfile.updateMany({
        where: { id: runner.id, approvalStatus: 'PENDING' },
        data: {
          approvalStatus: 'APPROVED',
          availabilityStatus: 'OFFLINE',
          reviewedAt: new Date(),
          reviewedByUserId: reviewerUserId,
          reviewReason: null,
        },
      });
      if (changed.count !== 1) this.invalidDecision();
      const roleChanged = await tx.user.updateMany({
        where: { id: runner.userId, role: 'CUSTOMER' },
        data: { role: 'RUNNER' },
      });
      if (roleChanged.count !== 1) this.invalidDecision();
      await this.audit(tx, reviewerUserId, 'runner.application.approved', runner.id, {
        approvalStatus: 'APPROVED',
        userRole: 'RUNNER',
      });
    });
  }

  public async reject(
    runnerId: string,
    reviewerUserId: string,
    reason: string,
  ): Promise<RunnerApplicationResponse> {
    return this.reviewTransaction(runnerId, reviewerUserId, async (tx, runner) => {
      const changed = await tx.runnerProfile.updateMany({
        where: { id: runner.id, approvalStatus: 'PENDING' },
        data: {
          approvalStatus: 'REJECTED',
          availabilityStatus: 'OFFLINE',
          reviewedAt: new Date(),
          reviewedByUserId: reviewerUserId,
          reviewReason: reason,
        },
      });
      if (changed.count !== 1) this.invalidDecision();
      await this.audit(tx, reviewerUserId, 'runner.application.rejected', runner.id, {
        approvalStatus: 'REJECTED',
      });
    });
  }

  public async suspend(
    runnerId: string,
    reviewerUserId: string,
    reason: string,
  ): Promise<RunnerApplicationResponse> {
    return this.reviewTransaction(runnerId, reviewerUserId, async (tx, runner) => {
      const changed = await tx.runnerProfile.updateMany({
        where: { id: runner.id, approvalStatus: 'APPROVED' },
        data: {
          approvalStatus: 'SUSPENDED',
          availabilityStatus: 'OFFLINE',
          reviewedAt: new Date(),
          reviewedByUserId: reviewerUserId,
          reviewReason: reason,
        },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Only approved runners can be suspended');
      }
      await this.audit(tx, reviewerUserId, 'runner.application.suspended', runner.id, {
        approvalStatus: 'SUSPENDED',
        availabilityStatus: 'OFFLINE',
      });
    });
  }

  private async reviewTransaction(
    runnerId: string,
    reviewerUserId: string,
    mutate: (tx: Prisma.TransactionClient, runner: RunnerProfile) => Promise<void>,
  ): Promise<RunnerApplicationResponse> {
    const runner = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.runnerProfile.findUnique({ where: { id: runnerId } });
      if (!existing) throw new NotFoundException('Runner application not found');
      await mutate(tx, existing);
      return tx.runnerProfile.findUniqueOrThrow({
        where: { id: runnerId },
        include: applicationInclude,
      });
    });
    return this.toResponse(runner);
  }

  private invalidDecision(): never {
    throw new ConflictException('Runner application has already been decided');
  }

  private async audit(
    tx: Prisma.TransactionClient,
    actorUserId: string,
    action: string,
    entityId: string,
    afterData: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorUserId,
        action,
        entityType: 'RunnerProfile',
        entityId,
        afterData,
      },
    });
  }

  private requireResponse(
    runner:
      | (RunnerProfile & {
          vehicles: Array<{
            id: string;
            type: string;
            plateNumber: string;
            maximumWeightKg: { toNumber(): number } | null;
            status: string;
          }>;
        })
      | null,
  ): RunnerApplicationResponse {
    if (!runner) throw new NotFoundException('Runner application not found');
    return this.toResponse(runner);
  }

  private toResponse(
    runner: RunnerProfile & {
      vehicles: Array<{
        id: string;
        type: string;
        plateNumber: string;
        maximumWeightKg: { toNumber(): number } | null;
        status: string;
      }>;
    },
  ): RunnerApplicationResponse {
    const vehicle = runner.vehicles[0];
    if (!vehicle) throw new ConflictException('Runner application vehicle is missing');
    return {
      id: runner.id,
      userId: runner.userId,
      fullName: runner.fullName,
      approvalStatus: runner.approvalStatus,
      availabilityStatus: runner.availabilityStatus,
      submittedAt: runner.submittedAt,
      reviewedAt: runner.reviewedAt,
      reviewReason: runner.reviewReason,
      vehicle: {
        ...vehicle,
        maximumWeightKg: vehicle.maximumWeightKg?.toNumber() ?? null,
      },
    };
  }

  private rethrowConflict(error: unknown, message: string): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as Prisma.PrismaClientKnownRequestError).code === 'P2002'
    ) {
      throw new ConflictException(message);
    }
    throw error;
  }
}
