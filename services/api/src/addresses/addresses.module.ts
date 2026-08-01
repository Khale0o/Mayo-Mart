import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { ServiceCoverageModule } from '../service-coverage/service-coverage.module';
import { LocationsModule } from '../locations/locations.module';
import { AddressesController } from './addresses.controller';
import { AddressesService } from './addresses.service';

@Module({
  imports: [AuthModule, ServiceCoverageModule, LocationsModule],
  controllers: [AddressesController],
  providers: [AddressesService],
})
export class AddressesModule {}
