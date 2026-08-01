import { BadRequestException } from '@nestjs/common';

import { ServiceCoverageRepository } from './service-coverage.repository';
import { ServiceCoverageService } from './service-coverage.service';

function repository(
  state?: 'AVAILABLE' | 'COMING_SOON' | 'TEMPORARILY_UNAVAILABLE',
): ServiceCoverageRepository {
  return {
    findCoveringZone: jest
      .fn()
      .mockResolvedValue(state ? { id: 'private-zone-id', coverageState: state } : null),
  } as unknown as ServiceCoverageRepository;
}

describe('ServiceCoverageService', () => {
  it.each([
    ['AVAILABLE', 'COVERAGE_AVAILABLE'],
    ['COMING_SOON', 'COVERAGE_COMING_SOON'],
    ['TEMPORARILY_UNAVAILABLE', 'COVERAGE_TEMPORARILY_UNAVAILABLE'],
  ] as const)('returns the safe %s state without zone internals', async (state, reasonCode) => {
    const service = new ServiceCoverageService(repository(state));
    await expect(service.check(30, 31)).resolves.toEqual({ state, reasonCode });
  });

  it('returns outside service area when no zone covers the point', async () => {
    const service = new ServiceCoverageService(repository());
    await expect(service.check(30, 31)).resolves.toEqual({
      state: 'OUTSIDE_SERVICE_AREA',
      reasonCode: 'COVERAGE_OUTSIDE_SERVICE_AREA',
    });
  });

  it('preserves AVAILABLE-only enforcement for existing order behavior', async () => {
    const service = new ServiceCoverageService(repository('COMING_SOON'));
    await expect(service.requireActiveCoverage(30, 31)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects null-island coordinates before querying PostGIS', async () => {
    const coverageRepository = repository('AVAILABLE');
    const findCoveringZone = jest.spyOn(coverageRepository, 'findCoveringZone');
    const service = new ServiceCoverageService(coverageRepository);
    await expect(service.check(0, 0)).rejects.toBeInstanceOf(BadRequestException);
    expect(findCoveringZone).not.toHaveBeenCalled();
  });
});
