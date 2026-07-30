import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { EmptyDecisionDto, ReviewReasonDto, RunnerApplicationFilterDto } from './runner.dto';
import type { RunnerApplicationResponse } from './runner.types';
import { RunnersService } from './runners.service';

@Controller('admin/runner-applications')
@UseGuards(AuthenticationGuard, RolesGuard)
@Roles('ADMIN', 'SUPER_ADMIN')
export class AdminRunnerApplicationsController {
  public constructor(private readonly runners: RunnersService) {}

  @Get()
  public list(@Query() filter: RunnerApplicationFilterDto): Promise<RunnerApplicationResponse[]> {
    return this.runners.list(filter.status);
  }

  @Get(':runnerId')
  public detail(
    @Param('runnerId', new ParseUUIDPipe({ version: '4' })) runnerId: string,
  ): Promise<RunnerApplicationResponse> {
    return this.runners.getById(runnerId);
  }

  @Post(':runnerId/approve')
  public approve(
    @CurrentUser() reviewer: AuthenticatedUser,
    @Param('runnerId', new ParseUUIDPipe({ version: '4' })) runnerId: string,
    @Body() body: EmptyDecisionDto,
  ): Promise<RunnerApplicationResponse> {
    void body;
    return this.runners.approve(runnerId, reviewer.id);
  }

  @Post(':runnerId/reject')
  public reject(
    @CurrentUser() reviewer: AuthenticatedUser,
    @Param('runnerId', new ParseUUIDPipe({ version: '4' })) runnerId: string,
    @Body() body: ReviewReasonDto,
  ): Promise<RunnerApplicationResponse> {
    return this.runners.reject(runnerId, reviewer.id, body.reason);
  }

  @Post(':runnerId/suspend')
  public suspend(
    @CurrentUser() reviewer: AuthenticatedUser,
    @Param('runnerId', new ParseUUIDPipe({ version: '4' })) runnerId: string,
    @Body() body: ReviewReasonDto,
  ): Promise<RunnerApplicationResponse> {
    return this.runners.suspend(runnerId, reviewer.id, body.reason);
  }
}
