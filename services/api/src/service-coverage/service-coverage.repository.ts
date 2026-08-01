import { Injectable } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import type { CoverageState, Prisma } from '../generated/prisma/client';
import { MAYO_15_CITY_CODE } from '../locations/locations.service';

interface CoveringZone {
  id: string;
  coverageState: CoverageState;
}

type QueryClient = Pick<Prisma.TransactionClient, '$queryRaw'>;

@Injectable()
export class ServiceCoverageRepository {
  public constructor(private readonly prisma: PrismaService) {}

  public async findCoveringZone(
    latitude: number,
    longitude: number,
    transaction?: QueryClient,
  ): Promise<CoveringZone | null> {
    const database = transaction ?? this.prisma;
    const zones = await database.$queryRaw<CoveringZone[]>`
      SELECT "id", "coverage_state" AS "coverageState"
      FROM "service_zones"
      WHERE "status" = 'ACTIVE'
        AND "city_code" = ${MAYO_15_CITY_CODE}
        AND ST_Covers(
          "boundary",
          ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)
        )
      ORDER BY
        "priority" DESC,
        CASE "coverage_state"
          WHEN 'TEMPORARILY_UNAVAILABLE' THEN 3
          WHEN 'AVAILABLE' THEN 2
          WHEN 'COMING_SOON' THEN 1
          ELSE 0
        END DESC,
        COALESCE("code", "id"::text) ASC
      LIMIT 1
    `;
    return zones[0] ?? null;
  }

  public async findActiveCoveringZoneId(
    latitude: number,
    longitude: number,
    transaction?: QueryClient,
  ): Promise<string | null> {
    const zone = await this.findCoveringZone(latitude, longitude, transaction);
    return zone?.coverageState === 'AVAILABLE' ? zone.id : null;
  }
}
