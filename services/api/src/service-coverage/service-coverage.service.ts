import { BadRequestException, Injectable } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client';
import { ServiceCoverageRepository } from './service-coverage.repository';

@Injectable()
export class ServiceCoverageService {
  public constructor(private readonly repository: ServiceCoverageRepository) {}

  public async requireActiveCoverage(
    latitude: number,
    longitude: number,
    transaction?: Pick<Prisma.TransactionClient, '$queryRaw'>,
  ): Promise<void> {
    const zoneId = await this.repository.findActiveCoveringZoneId(latitude, longitude, transaction);
    if (!zoneId) {
      throw new BadRequestException('Address is outside the active service area');
    }
  }
}
