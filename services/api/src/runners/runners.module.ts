import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { AdminRunnerApplicationsController } from './admin-runner-applications.controller';
import { ApprovedRunnerGuard } from './approved-runner.guard';
import { RunnerApplicationController } from './runner-application.controller';
import { RunnersService } from './runners.service';

@Module({
  imports: [AuthModule],
  controllers: [RunnerApplicationController, AdminRunnerApplicationsController],
  providers: [RunnersService, ApprovedRunnerGuard],
  exports: [ApprovedRunnerGuard],
})
export class RunnersModule {}
