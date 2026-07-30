import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CustomerSelfService } from '../auth/customer-self-service.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PutCustomerProfileDto } from './customer-profile.dto';
import { CustomersService, type CustomerProfileResponse } from './customers.service';

@Controller('customer/profile')
@UseGuards(AuthenticationGuard, RolesGuard)
@CustomerSelfService()
export class CustomersController {
  public constructor(private readonly customersService: CustomersService) {}

  @Get()
  public getProfile(@CurrentUser() user: AuthenticatedUser): Promise<CustomerProfileResponse> {
    return this.customersService.getProfile(user.id);
  }

  @Put()
  public putProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: PutCustomerProfileDto,
  ): Promise<CustomerProfileResponse> {
    return this.customersService.putProfile(user.id, body.fullName);
  }
}
