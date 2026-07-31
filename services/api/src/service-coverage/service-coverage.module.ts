import { Module } from '@nestjs/common';

import { ServiceCoverageRepository } from './service-coverage.repository';
import { ServiceCoverageService } from './service-coverage.service';

@Module({
  providers: [ServiceCoverageRepository, ServiceCoverageService],
  exports: [ServiceCoverageRepository, ServiceCoverageService],
})
export class ServiceCoverageModule {}
