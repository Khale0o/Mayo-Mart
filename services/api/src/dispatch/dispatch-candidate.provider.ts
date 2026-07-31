import { Injectable } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import { OperationalRedisService } from '../operations/operational-redis.service';
import { ServiceCoverageRepository } from '../service-coverage/service-coverage.repository';

export interface DispatchCandidate {
  runnerId: string;
  distanceEstimateMeters: number;
  metricSource: 'DISPATCH_POSTGIS_ESTIMATE';
}

interface DistanceRow {
  distance: number;
}

@Injectable()
export class DispatchCandidateProvider {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly redis: OperationalRedisService,
    private readonly coverage: ServiceCoverageRepository,
  ) {}

  public async find(
    orderId: string,
    dispatchRunId: string,
    radiusMeters: number,
    limit: number,
  ): Promise<DispatchCandidate[]> {
    const stop = await this.prisma.orderStop.findFirstOrThrow({
      where: { orderId },
      orderBy: { sequence: 'asc' },
      select: { latitude: true, longitude: true },
    });
    const orderZoneId = await this.coverage.findActiveCoveringZoneId(
      stop.latitude.toNumber(),
      stop.longitude.toNumber(),
    );
    if (!orderZoneId) return [];
    const runners = await this.prisma.runnerProfile.findMany({
      where: {
        approvalStatus: 'APPROVED',
        availabilityStatus: 'ONLINE',
        user: { status: 'ACTIVE', role: 'RUNNER' },
        vehicles: { some: { status: 'ACTIVE' } },
        assignments: { none: { status: 'ACTIVE' } },
        dispatchOffers: { none: { dispatchRunId } },
        currentServiceZoneId: orderZoneId,
        currentServiceZone: { status: 'ACTIVE' },
      },
      select: { id: true, currentServiceZoneId: true },
    });
    const candidates: DispatchCandidate[] = [];
    for (const runner of runners) {
      const presence = await this.redis.getPresence(runner.id);
      if (!presence || presence.serviceZoneId !== runner.currentServiceZoneId) continue;
      const rows = await this.prisma.$queryRaw<DistanceRow[]>`
        SELECT ROUND(ST_Distance(
          ST_SetSRID(ST_MakePoint(${presence.longitude}, ${presence.latitude}), 4326)::geography,
          ST_SetSRID(ST_MakePoint(${stop.longitude}, ${stop.latitude}), 4326)::geography
        ))::integer AS "distance"
      `;
      const distance = rows[0]?.distance;
      if (distance === undefined || distance > radiusMeters) continue;
      candidates.push({
        runnerId: runner.id,
        distanceEstimateMeters: distance,
        metricSource: 'DISPATCH_POSTGIS_ESTIMATE',
      });
    }
    return candidates
      .sort(
        (left, right) =>
          left.distanceEstimateMeters - right.distanceEstimateMeters ||
          left.runnerId.localeCompare(right.runnerId),
      )
      .slice(0, limit);
  }
}
