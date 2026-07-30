import { Injectable } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import type { Prisma } from '../generated/prisma/client';

interface CoveringZone {
  id: string;
}

type QueryClient = Pick<Prisma.TransactionClient, '$queryRaw'>;

@Injectable()
export class ServiceCoverageRepository {
  public constructor(private readonly prisma: PrismaService) {}

  public async findActiveCoveringZoneId(
    latitude: number,
    longitude: number,
    transaction?: QueryClient,
  ): Promise<string | null> {
    const database = transaction ?? this.prisma;
    const zones = await database.$queryRaw<CoveringZone[]>`
      SELECT "id"
      FROM "service_zones"
      WHERE "status" = 'ACTIVE'
        AND ST_Covers(
          "boundary",
          ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)
        )
      ORDER BY "id"
      LIMIT 1
    `;
    return zones[0]?.id ?? null;
  }
}
