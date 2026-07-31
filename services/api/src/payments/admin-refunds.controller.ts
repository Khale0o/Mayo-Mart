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
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateRefundDto } from './payment.dto';
import { PaymentsService, type RefundResponse } from './payments.service';

@Controller('admin/orders/:orderId/refunds')
@UseGuards(AuthenticationGuard, RolesGuard)
@Roles('FINANCE', 'ADMIN', 'SUPER_ADMIN')
export class AdminRefundsController {
  public constructor(private readonly payments: PaymentsService) {}

  @Post()
  public create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() body: CreateRefundDto,
  ): Promise<RefundResponse> {
    return this.payments.requestRefund(user.id, orderId, idempotencyKey ?? '', body);
  }

  @Get()
  public list(
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
  ): Promise<RefundResponse[]> {
    return this.payments.listRefunds(orderId);
  }
}
