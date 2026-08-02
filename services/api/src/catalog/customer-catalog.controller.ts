import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';

import type { AuthenticatedUser } from '../auth/auth.types';
import { AuthenticationGuard } from '../auth/authentication.guard';
import { CustomerSelfService } from '../auth/customer-self-service.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CustomerCatalogService } from './customer-catalog.service';
import {
  AddressScopedQueryDto,
  CatalogQueryDto,
  DiscoveryQueryDto,
  ProductQueryDto,
  SearchQueryDto,
} from './customer-catalog.dto';

@Controller('customer')
@UseGuards(AuthenticationGuard, RolesGuard)
@CustomerSelfService()
export class CustomerCatalogController {
  public constructor(private readonly catalog: CustomerCatalogService) {}

  @Get('categories')
  public categories(): Promise<object[]> {
    return this.catalog.categories();
  }

  @Get('discovery')
  public discovery(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: DiscoveryQueryDto,
  ): Promise<object> {
    return this.catalog.discovery(user.id, query);
  }

  @Get('search')
  public search(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SearchQueryDto,
  ): Promise<object> {
    return this.catalog.search(user.id, query);
  }

  @Get('merchants/:merchantId')
  public merchant(
    @CurrentUser() user: AuthenticatedUser,
    @Param('merchantId', new ParseUUIDPipe({ version: '4' })) merchantId: string,
    @Query() query: AddressScopedQueryDto,
  ): Promise<object> {
    return this.catalog.merchant(user.id, merchantId, query.addressId);
  }

  @Get('branches/:branchId/catalog')
  public branchCatalog(
    @CurrentUser() user: AuthenticatedUser,
    @Param('branchId', new ParseUUIDPipe({ version: '4' })) branchId: string,
    @Query() query: CatalogQueryDto,
  ): Promise<object> {
    return this.catalog.catalog(user.id, branchId, query);
  }

  @Get('products/:productId')
  public product(
    @Param('productId', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Query() query: ProductQueryDto,
  ): Promise<object> {
    return this.catalog.product(productId, query.branchId);
  }
}
