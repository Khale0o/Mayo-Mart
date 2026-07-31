import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { OperationalRedisService } from '../operations/operational-redis.service';
import { ServiceCoverageRepository } from '../service-coverage/service-coverage.repository';
import type { RunnerLocationDto } from './runner-availability.dto';

export interface AvailabilityResponse {
  availabilityStatus: 'OFFLINE' | 'ONLINE' | 'BUSY';
  presenceFresh: boolean;
  serviceZoneId: string | null;
  presenceTtlSeconds: number | null;
}

export interface FreshRunnerPresence {
  serviceZoneId: string;
}

@Injectable()
export class RunnerPresenceService {
  private readonly maxAgeMs: number;
  private readonly futureSkewMs: number;

  public constructor(
    private readonly prisma: PrismaService,
    private readonly redis: OperationalRedisService,
    private readonly coverage: ServiceCoverageRepository,
    config: ConfigService,
  ) {
    this.maxAgeMs = config.get<number>('RUNNER_LOCATION_MAX_AGE_SECONDS', 120) * 1000;
    this.futureSkewMs = config.get<number>('RUNNER_LOCATION_FUTURE_SKEW_SECONDS', 30) * 1000;
  }

  public async get(userId: string): Promise<AvailabilityResponse> {
    const runner = await this.runner(userId);
    const presence = await this.redis.getPresence(runner.id);
    const ttl = presence ? await this.redis.ttl(runner.id) : -2;
    return {
      availabilityStatus: runner.availabilityStatus,
      presenceFresh: Boolean(presence && ttl > 0),
      serviceZoneId: presence?.serviceZoneId ?? runner.currentServiceZoneId,
      presenceTtlSeconds: ttl > 0 ? ttl : null,
    };
  }

  public async freshPresence(runnerId: string): Promise<FreshRunnerPresence | null> {
    const presence = await this.redis.getPresence(runnerId);
    if (!presence || (await this.redis.ttl(runnerId)) <= 0) return null;
    return { serviceZoneId: presence.serviceZoneId };
  }

  public async online(userId: string, location: RunnerLocationDto): Promise<AvailabilityResponse> {
    const runner = await this.runner(userId);
    this.assertTimestamp(location.locationTimestamp);
    const activeVehicles = await this.prisma.vehicle.count({
      where: { runnerId: runner.id, status: 'ACTIVE' },
    });
    if (activeVehicles === 0) throw new ConflictException('An active vehicle is required');
    if (runner.availabilityStatus === 'BUSY') {
      throw new ConflictException('Busy runner cannot go online');
    }
    const zoneId = await this.coverage.findActiveCoveringZoneId(
      location.latitude,
      location.longitude,
    );
    if (!zoneId) throw new BadRequestException('Location is outside active service coverage');
    await this.redis.setOnline({
      runnerId: runner.id,
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy: location.accuracy,
      serviceZoneId: zoneId,
      locationTimestampMs: location.locationTimestamp.getTime(),
    });
    try {
      await this.prisma.runnerProfile.update({
        where: { id: runner.id },
        data: { availabilityStatus: 'ONLINE', currentServiceZoneId: zoneId },
      });
    } catch (error) {
      await this.redis.remove(runner.id);
      throw error;
    }
    return this.get(userId);
  }

  public async heartbeat(
    userId: string,
    location: RunnerLocationDto,
  ): Promise<AvailabilityResponse> {
    const runner = await this.runner(userId);
    if (!['ONLINE', 'BUSY'].includes(runner.availabilityStatus)) {
      throw new ConflictException('Runner is not online');
    }
    this.assertTimestamp(location.locationTimestamp);
    const zoneId = await this.coverage.findActiveCoveringZoneId(
      location.latitude,
      location.longitude,
    );
    if (!zoneId) throw new BadRequestException('Location is outside active service coverage');
    const presence = await this.redis.heartbeat({
      runnerId: runner.id,
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy: location.accuracy,
      serviceZoneId: zoneId,
      locationTimestampMs: location.locationTimestamp.getTime(),
    });
    if (!presence) {
      throw new ServiceUnavailableException('Runner presence expired; go online again');
    }
    await this.prisma.runnerProfile.update({
      where: { id: runner.id },
      data: { currentServiceZoneId: zoneId },
    });
    return this.get(userId);
  }

  public async offline(userId: string): Promise<AvailabilityResponse> {
    const runner = await this.runner(userId);
    await this.prisma.$transaction(
      async (tx) => {
        const changed = await tx.runnerProfile.updateMany({
          where: {
            id: runner.id,
            availabilityStatus: { not: 'BUSY' },
            assignments: { none: { status: 'ACTIVE' } },
          },
          data: { availabilityStatus: 'OFFLINE', currentServiceZoneId: null },
        });
        if (changed.count !== 1) {
          throw new ConflictException('Assigned runner cannot go offline');
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await this.redis.remove(runner.id);
    return this.get(userId);
  }

  public async reconcileStale(): Promise<number> {
    const online = await this.prisma.runnerProfile.findMany({
      where: { availabilityStatus: 'ONLINE' },
      select: { id: true },
    });
    const stale: string[] = [];
    for (const runner of online) {
      if (!(await this.redis.getPresence(runner.id))) stale.push(runner.id);
    }
    if (stale.length === 0) return 0;
    const changed = await this.prisma.runnerProfile.updateMany({
      where: { id: { in: stale }, availabilityStatus: 'ONLINE' },
      data: { availabilityStatus: 'OFFLINE', currentServiceZoneId: null },
    });
    return changed.count;
  }

  private async runner(userId: string): Promise<{
    id: string;
    availabilityStatus: 'OFFLINE' | 'ONLINE' | 'BUSY';
    currentServiceZoneId: string | null;
  }> {
    return this.prisma.runnerProfile.findUniqueOrThrow({
      where: { userId },
      select: {
        id: true,
        availabilityStatus: true,
        currentServiceZoneId: true,
      },
    });
  }

  private assertTimestamp(timestamp: Date): void {
    const age = Date.now() - timestamp.getTime();
    if (age > this.maxAgeMs || age < -this.futureSkewMs) {
      throw new BadRequestException('Location timestamp is outside the accepted clock window');
    }
  }
}
