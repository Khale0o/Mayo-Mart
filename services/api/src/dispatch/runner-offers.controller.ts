import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ApprovedRunnerGuard } from '../runners/approved-runner.guard';
import { RejectOfferDto } from './dispatch.dto';
import { RunnerOffersService } from './runner-offers.service';

@Controller('runner')
@UseGuards(AuthenticationGuard, ApprovedRunnerGuard)
export class RunnerOffersController {
  public constructor(private readonly offers: RunnerOffersService) {}

  @Get('offers')
  public list(@CurrentUser() user: AuthenticatedUser): Promise<unknown> {
    return this.offers.list(user.id);
  }

  @Get('offers/:offerId')
  public get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', new ParseUUIDPipe({ version: '4' })) offerId: string,
  ): Promise<unknown> {
    return this.offers.get(user.id, offerId);
  }

  @Post('offers/:offerId/accept')
  public accept(
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', new ParseUUIDPipe({ version: '4' })) offerId: string,
  ): Promise<unknown> {
    return this.offers.accept(user.id, offerId);
  }

  @Post('offers/:offerId/reject')
  public reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('offerId', new ParseUUIDPipe({ version: '4' })) offerId: string,
    @Body() body: RejectOfferDto,
  ): Promise<unknown> {
    return this.offers.reject(user.id, offerId, body.reasonCode);
  }

  @Get('active-order')
  public activeOrder(@CurrentUser() user: AuthenticatedUser): Promise<unknown> {
    return this.offers.activeOrder(user.id);
  }

  @Post('active-order/start')
  public startActiveOrder(@CurrentUser() user: AuthenticatedUser): Promise<unknown> {
    return this.offers.startActiveOrder(user.id);
  }

  @Post('active-order/stops/:stopId/arrive')
  public arriveAtStop(
    @CurrentUser() user: AuthenticatedUser,
    @Param('stopId', new ParseUUIDPipe({ version: '4' })) stopId: string,
  ): Promise<unknown> {
    return this.offers.arriveAtStop(user.id, stopId);
  }

  @Post('active-order/stops/:stopId/complete')
  public completeStop(
    @CurrentUser() user: AuthenticatedUser,
    @Param('stopId', new ParseUUIDPipe({ version: '4' })) stopId: string,
  ): Promise<unknown> {
    return this.offers.completeStop(user.id, stopId);
  }

  @Post('active-order/complete')
  public completeActiveOrder(@CurrentUser() user: AuthenticatedUser): Promise<unknown> {
    return this.offers.completeActiveOrder(user.id);
  }
}
