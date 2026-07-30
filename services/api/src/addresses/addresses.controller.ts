import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CustomerSelfService } from '../auth/customer-self-service.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateAddressDto, UpdateAddressDto } from './address.dto';
import { AddressesService, type AddressResponse } from './addresses.service';

@Controller('customer/addresses')
@UseGuards(AuthenticationGuard, RolesGuard)
@CustomerSelfService()
export class AddressesController {
  public constructor(private readonly addressesService: AddressesService) {}

  @Get()
  public list(@CurrentUser() user: AuthenticatedUser): Promise<AddressResponse[]> {
    return this.addressesService.list(user.id);
  }

  @Post()
  public create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateAddressDto,
  ): Promise<AddressResponse> {
    return this.addressesService.create(user.id, body);
  }

  @Patch(':id')
  public update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: UpdateAddressDto,
  ): Promise<AddressResponse> {
    return this.addressesService.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  public remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<void> {
    return this.addressesService.remove(user.id, id);
  }
}
