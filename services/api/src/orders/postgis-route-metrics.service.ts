import { Injectable } from '@nestjs/common';

import { PrismaService } from '../database/prisma.service';
import type { RouteMetrics, RouteMetricsProvider } from './route-metrics.provider';

@Injectable()
export class PostgisRouteMetricsService implements RouteMetricsProvider {
  public constructor(private readonly prisma: PrismaService) {}

  public async estimate(orderId: string, multiplier: number): Promise<RouteMetrics> {
    const rows = await this.prisma.$queryRaw<Array<{ meters: number }>>`
      WITH points AS (
        SELECT "sequence" AS position, "location" FROM "order_stops"
        WHERE "order_id" = ${orderId}::uuid
        UNION ALL
        SELECT 4 AS position, "delivery_location" FROM "orders"
        WHERE "id" = ${orderId}::uuid
      ), segments AS (
        SELECT ST_Distance(
          "location"::geography,
          (lead("location") OVER (ORDER BY position))::geography
        ) AS meters
        FROM points
      )
      SELECT COALESCE(sum(meters), 0)::double precision AS meters
      FROM segments
    `;
    return {
      source: 'POSTGIS_ESTIMATE',
      distanceMeters: Math.round((rows[0]?.meters ?? 0) * multiplier),
    };
  }
}
