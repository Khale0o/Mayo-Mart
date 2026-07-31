import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApprovedRunnerGuard } from '../runners/approved-runner.guard';
import { RunnerLocationDto } from './runner-availability.dto';
import { type AvailabilityResponse, RunnerPresenceService } from './runner-presence.service';

@Controller('runner/availability')
@UseGuards(AuthenticationGuard, ApprovedRunnerGuard)
export class RunnerAvailabilityController {
  public constructor(private readonly presence: RunnerPresenceService) {}

  @Get()
  public get(@CurrentUser() user: AuthenticatedUser): Promise<AvailabilityResponse> {
    return this.presence.get(user.id);
  }

  @Post('online')
  public online(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: RunnerLocationDto,
  ): Promise<AvailabilityResponse> {
    return this.presence.online(user.id, body);
  }

  @Post('heartbeat')
  public heartbeat(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: RunnerLocationDto,
  ): Promise<AvailabilityResponse> {
    return this.presence.heartbeat(user.id, body);
  }

  @Post('offline')
  public offline(@CurrentUser() user: AuthenticatedUser): Promise<AvailabilityResponse> {
    return this.presence.offline(user.id);
  }
}
