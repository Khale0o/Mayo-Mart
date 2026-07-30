import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  CreateRunnerApplicationDto,
  EmptyDecisionDto,
  UpdateRunnerApplicationDto,
} from './runner.dto';
import type { RunnerApplicationResponse } from './runner.types';
import { RunnersService } from './runners.service';

@Controller('runner/application')
@UseGuards(AuthenticationGuard, RolesGuard)
export class RunnerApplicationController {
  public constructor(private readonly runners: RunnersService) {}

  @Get()
  @Roles('CUSTOMER', 'RUNNER')
  public getOwn(@CurrentUser() user: AuthenticatedUser): Promise<RunnerApplicationResponse> {
    return this.runners.getOwn(user.id);
  }

  @Post()
  @Roles('CUSTOMER')
  public create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateRunnerApplicationDto,
  ): Promise<RunnerApplicationResponse> {
    return this.runners.create(user.id, body);
  }

  @Patch()
  @Roles('CUSTOMER', 'RUNNER')
  public update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateRunnerApplicationDto,
  ): Promise<RunnerApplicationResponse> {
    return this.runners.update(user.id, body);
  }

  @Post('resubmit')
  @Roles('CUSTOMER')
  public resubmit(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: EmptyDecisionDto,
  ): Promise<RunnerApplicationResponse> {
    void body;
    return this.runners.resubmit(user.id);
  }
}
