import { BadRequestException, Injectable } from '@nestjs/common';

import type { CoverageState, Prisma } from '../generated/prisma/client';
import { ServiceCoverageRepository } from './service-coverage.repository';

export interface CoverageResponse {
  state: CoverageState;
  reasonCode:
    | 'COVERAGE_AVAILABLE'
    | 'COVERAGE_COMING_SOON'
    | 'COVERAGE_OUTSIDE_SERVICE_AREA'
    | 'COVERAGE_TEMPORARILY_UNAVAILABLE';
}

@Injectable()
export class ServiceCoverageService {
  public constructor(private readonly repository: ServiceCoverageRepository) {}

  public async check(
    latitude: number,
    longitude: number,
    transaction?: Pick<Prisma.TransactionClient, '$queryRaw'>,
  ): Promise<CoverageResponse> {
    this.assertCoordinates(latitude, longitude);
    const zone = await this.repository.findCoveringZone(latitude, longitude, transaction);
    const state = zone?.coverageState ?? 'OUTSIDE_SERVICE_AREA';
    return { state, reasonCode: this.reasonCode(state) };
  }

  public async requireActiveCoverage(
    latitude: number,
    longitude: number,
    transaction?: Pick<Prisma.TransactionClient, '$queryRaw'>,
  ): Promise<void> {
    const result = await this.check(latitude, longitude, transaction);
    if (result.state !== 'AVAILABLE') {
      throw new BadRequestException({
        code: result.reasonCode,
        message: 'Address is outside the active service area',
      });
    }
  }

  private assertCoordinates(latitude: number, longitude: number): void {
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      (latitude === 0 && longitude === 0)
    ) {
      throw new BadRequestException({
        code: 'ADDRESS_COORDINATES_INVALID',
        message: 'Address coordinates are invalid',
      });
    }
  }

  private reasonCode(state: CoverageState): CoverageResponse['reasonCode'] {
    switch (state) {
      case 'AVAILABLE':
        return 'COVERAGE_AVAILABLE';
      case 'COMING_SOON':
        return 'COVERAGE_COMING_SOON';
      case 'TEMPORARILY_UNAVAILABLE':
        return 'COVERAGE_TEMPORARILY_UNAVAILABLE';
      case 'OUTSIDE_SERVICE_AREA':
        return 'COVERAGE_OUTSIDE_SERVICE_AREA';
    }
  }
}
