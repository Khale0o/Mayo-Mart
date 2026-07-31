import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PostgisRouteMetricsService } from '../orders/postgis-route-metrics.service';
import { ROUTE_METRICS_PROVIDER } from '../orders/route-metrics.provider';
import { PricingController } from './pricing.controller';
import { PricingEngineService } from './pricing-engine.service';
import { PricingService } from './pricing.service';

@Module({
  imports: [AuthModule],
  controllers: [PricingController],
  providers: [
    PricingService,
    PricingEngineService,
    PostgisRouteMetricsService,
    { provide: ROUTE_METRICS_PROVIDER, useExisting: PostgisRouteMetricsService },
  ],
  exports: [PricingService, PricingEngineService, ROUTE_METRICS_PROVIDER],
})
export class PricingModule {}
