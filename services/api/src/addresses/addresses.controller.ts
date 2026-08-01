import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Headers,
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
import { CoverageCheckDto, CreateAddressDto, UpdateAddressDto } from './address.dto';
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
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body() body: CreateAddressDto,
  ): Promise<AddressResponse> {
    return this.addressesService.create(user.id, idempotencyKey ?? '', body);
  }

  @Post('coverage-check')
  @HttpCode(HttpStatus.OK)
  public checkCoverage(
    @Body() body: CoverageCheckDto,
  ): ReturnType<AddressesService['checkCoverage']> {
    return this.addressesService.checkCoverage(body);
  }

  @Get(':addressId')
  public get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('addressId', new ParseUUIDPipe({ version: '4' })) addressId: string,
  ): Promise<AddressResponse> {
    return this.addressesService.get(user.id, addressId);
  }

  @Patch(':addressId')
  public update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('addressId', new ParseUUIDPipe({ version: '4' })) addressId: string,
    @Body() body: UpdateAddressDto,
  ): Promise<AddressResponse> {
    return this.addressesService.update(user.id, addressId, body);
  }

  @Post(':addressId/default')
  @HttpCode(HttpStatus.OK)
  public setDefault(
    @CurrentUser() user: AuthenticatedUser,
    @Param('addressId', new ParseUUIDPipe({ version: '4' })) addressId: string,
  ): Promise<AddressResponse> {
    return this.addressesService.setDefault(user.id, addressId);
  }

  @Delete(':addressId')
  @HttpCode(HttpStatus.NO_CONTENT)
  public remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('addressId', new ParseUUIDPipe({ version: '4' })) addressId: string,
  ): Promise<void> {
    return this.addressesService.remove(user.id, addressId);
  }
}
