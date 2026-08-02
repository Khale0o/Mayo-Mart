import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { BranchHoursService } from './branch-hours.service';
import { CustomerCatalogController } from './customer-catalog.controller';
import { CustomerCatalogService } from './customer-catalog.service';

@Module({
  imports: [AuthModule],
  controllers: [CustomerCatalogController],
  providers: [BranchHoursService, CustomerCatalogService],
  exports: [BranchHoursService],
})
export class CatalogModule {}
