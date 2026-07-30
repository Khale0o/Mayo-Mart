import { BadRequestException } from '@nestjs/common';

import { ServiceCoverageRepository } from './service-coverage.repository';
import { ServiceCoverageService } from './service-coverage.service';

describe('ServiceCoverageService', () => {
  it('accepts a point covered by an active zone', async () => {
    const repository = {
      findActiveCoveringZoneId: jest.fn().mockResolvedValue('zone-id'),
    } as unknown as ServiceCoverageRepository;
    const service = new ServiceCoverageService(repository);

    await expect(service.requireActiveCoverage(30, 31)).resolves.toBeUndefined();
  });

  it('returns a controlled error outside active coverage', async () => {
    const repository = {
      findActiveCoveringZoneId: jest.fn().mockResolvedValue(null),
    } as unknown as ServiceCoverageRepository;
    const service = new ServiceCoverageService(repository);

    await expect(service.requireActiveCoverage(30, 31)).rejects.toBeInstanceOf(BadRequestException);
  });
});
