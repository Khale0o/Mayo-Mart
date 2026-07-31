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
import { AdminDispatchService } from './admin-dispatch.service';
import { AdminDispatchQueryDto, ManualAssignmentDto } from './dispatch.dto';

@Controller('admin/dispatch/orders')
@UseGuards(AuthenticationGuard, RolesGuard)
@Roles('DISPATCHER', 'ADMIN', 'SUPER_ADMIN')
export class AdminDispatchController {
  public constructor(private readonly dispatch: AdminDispatchService) {}

  @Get()
  public list(@Query() query: AdminDispatchQueryDto): Promise<unknown> {
    return this.dispatch.list(query.status);
  }

  @Get(':orderId')
  public detail(
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
  ): Promise<unknown> {
    return this.dispatch.detail(orderId);
  }

  @Post(':orderId/retry')
  public retry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
  ): Promise<unknown> {
    return this.dispatch.retry(user.id, orderId);
  }

  @Post(':orderId/assign')
  public assign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderId', new ParseUUIDPipe({ version: '4' })) orderId: string,
    @Body() body: ManualAssignmentDto,
  ): Promise<unknown> {
    return this.dispatch.manualAssign(user.id, orderId, body.runnerId);
  }
}
