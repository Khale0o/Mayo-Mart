import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { OrdersModule } from '../orders/orders.module';
import { RunnersModule } from '../runners/runners.module';
import { ServiceCoverageModule } from '../service-coverage/service-coverage.module';
import { AdminDispatchController } from './admin-dispatch.controller';
import { AdminDispatchService } from './admin-dispatch.service';
import { AssignmentService } from './assignment.service';
import { DispatchCandidateProvider } from './dispatch-candidate.provider';
import { DispatchQueueService } from './dispatch-queue.service';
import { RunnerAvailabilityController } from './runner-availability.controller';
import { RunnerOffersController } from './runner-offers.controller';
import { RunnerOffersService } from './runner-offers.service';
import { RunnerPresenceService } from './runner-presence.service';

@Module({
  imports: [AuthModule, RunnersModule, OrdersModule, ServiceCoverageModule],
  controllers: [RunnerAvailabilityController, RunnerOffersController, AdminDispatchController],
  providers: [
    RunnerPresenceService,
    DispatchCandidateProvider,
    DispatchQueueService,
    AssignmentService,
    RunnerOffersService,
    AdminDispatchService,
  ],
  exports: [RunnerPresenceService, DispatchCandidateProvider],
})
export class DispatchModule {}
