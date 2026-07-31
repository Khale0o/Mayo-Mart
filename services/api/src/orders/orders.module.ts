import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PricingModule } from '../pricing/pricing.module';
import { ServiceCoverageModule } from '../service-coverage/service-coverage.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { ExecutionStateService } from './execution-state.service';
import { OrderStateService } from './order-state.service';

@Module({
  imports: [AuthModule, ServiceCoverageModule, PricingModule],
  controllers: [OrdersController],
  providers: [OrdersService, OrderStateService, ExecutionStateService],
  exports: [OrderStateService, ExecutionStateService],
})
export class OrdersModule {}
