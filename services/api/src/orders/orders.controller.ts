import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { CustomerSelfService } from '../auth/customer-self-service.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CancelOrderDto, EmptyQuoteDto, OrderDraftDto, OrderListQueryDto } from './order.dto';
import { OrdersService, type OrderPage, type OrderResponse } from './orders.service';

@Controller('customer/orders')
@UseGuards(AuthenticationGuard, RolesGuard)
@CustomerSelfService()
export class OrdersController {
  public constructor(private readonly orders: OrdersService) {}
  @Post() public create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: OrderDraftDto,
  ): Promise<OrderResponse> {
    return this.orders.create(user.id, body);
  }
  @Get() public list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: OrderListQueryDto,
  ): Promise<OrderPage> {
    return this.orders.list(user.id, query);
  }
  @Get(':orderId') public get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
  ): Promise<OrderResponse> {
    return this.orders.get(user.id, orderId);
  }
  @Patch(':orderId') public update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() body: OrderDraftDto,
  ): Promise<OrderResponse> {
    return this.orders.update(user.id, orderId, body);
  }
  @Post(':orderId/cancel') public cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() body: CancelOrderDto,
  ): Promise<OrderResponse> {
    return this.orders.cancel(user.id, orderId, body);
  }
  @Post(':orderId/quote') public quote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() body: EmptyQuoteDto,
  ): Promise<object> {
    void body;
    return this.orders.createQuote(user.id, orderId);
  }
  @Get(':orderId/quote') public getQuote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
  ): Promise<object> {
    return this.orders.getQuote(user.id, orderId);
  }
  @Post(':orderId/quote/confirm') public confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() body: EmptyQuoteDto,
  ): Promise<OrderResponse> {
    void body;
    return this.orders.confirmQuote(user.id, orderId);
  }
}
