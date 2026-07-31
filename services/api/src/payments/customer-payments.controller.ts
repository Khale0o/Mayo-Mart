import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CustomerSelfService } from '../auth/customer-self-service.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { EmptyPaymentDto, SimulatePaymentDto } from './payment.dto';
import { PaymentsService, type PaymentResponse } from './payments.service';

@Controller('customer/orders/:orderId')
@UseGuards(AuthenticationGuard, RolesGuard)
@CustomerSelfService()
export class CustomerPaymentsController {
  public constructor(private readonly payments: PaymentsService) {}

  @Post('payments')
  public create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() body: EmptyPaymentDto,
  ): Promise<PaymentResponse> {
    void body;
    return this.payments.create(user.id, orderId, idempotencyKey ?? '');
  }

  @Get('payment')
  public get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
  ): Promise<PaymentResponse> {
    return this.payments.get(user.id, orderId);
  }

  @Post('payment/cancel')
  public cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() body: EmptyPaymentDto,
  ): Promise<PaymentResponse> {
    void body;
    return this.payments.cancel(user.id, orderId);
  }

  @Post('payment/simulate')
  public simulate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() body: SimulatePaymentDto,
  ): Promise<PaymentResponse> {
    return this.payments.simulate(user.id, orderId, body.scenario, body.eventId);
  }
}
