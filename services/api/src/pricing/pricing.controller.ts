import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { PricingRule } from '../generated/prisma/client';
import { CreatePricingRuleDto, EmptyPricingActionDto, UpdatePricingRuleDto } from './pricing.dto';
import { PricingService } from './pricing.service';

@Controller('admin/pricing-rules')
@UseGuards(AuthenticationGuard, RolesGuard)
@Roles('ADMIN', 'SUPER_ADMIN')
export class PricingController {
  public constructor(private readonly pricing: PricingService) {}
  @Get() public list(): Promise<PricingRule[]> {
    return this.pricing.list();
  }
  @Post() public create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePricingRuleDto,
  ): Promise<PricingRule> {
    return this.pricing.create(user.id, body);
  }
  @Get(':id') public get(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<PricingRule> {
    return this.pricing.get(id);
  }
  @Patch(':id') public update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: UpdatePricingRuleDto,
  ): Promise<PricingRule> {
    return this.pricing.update(id, body);
  }
  @Post(':id/activate') public activate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: EmptyPricingActionDto,
  ): Promise<PricingRule> {
    void body;
    return this.pricing.activate(id, user.id);
  }
  @Post(':id/deactivate') public deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: EmptyPricingActionDto,
  ): Promise<PricingRule> {
    void body;
    return this.pricing.deactivate(id, user.id);
  }
}
