import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { BranchHoursService } from './branch-hours.service';
import { CustomerCatalogService } from './customer-catalog.service';

describe('CustomerCatalogService visibility policy', () => {
  const addressId = '10000000-0000-4000-8000-000000000001';
  const branchId = '10000000-0000-4000-8000-000000000002';

  it('includes DEMO classification only with explicit development opt-in', async () => {
    const { service, branchFindMany } = fixture({
      APP_ENV: 'development',
      CATALOG_DEMO_DATA_ENABLED: true,
    });
    await service.discovery('user-id', { addressId, limit: 20 });
    const invocation = branchFindMany.mock.calls[0]?.[0];
    expect(invocation?.where?.merchant).toMatchObject({
      verificationClassification: { in: ['VERIFIED', 'DEMO'] },
    });
  });

  it('uses verified-only visibility without the explicit development flag', async () => {
    const { service, branchFindMany } = fixture({ APP_ENV: 'development' });
    await service.discovery('user-id', { addressId, limit: 20 });
    const invocation = branchFindMany.mock.calls[0]?.[0];
    expect(invocation?.where?.merchant).toMatchObject({
      verificationClassification: 'VERIFIED',
    });
  });

  function fixture(configuration: Record<string, unknown>): {
    service: CustomerCatalogService;
    branchFindMany: jest.MockedFunction<
      (args: Prisma.MerchantBranchFindManyArgs) => Promise<never[]>
    >;
  } {
    const branchFindMany = jest
      .fn<Promise<never[]>, [Prisma.MerchantBranchFindManyArgs]>()
      .mockResolvedValue([]);
    const prisma = {
      address: {
        findFirst: jest.fn().mockResolvedValue({
          cityCode: 'MAYO_15',
          coverageState: 'AVAILABLE',
          latitude: new Prisma.Decimal(31),
          longitude: new Prisma.Decimal(31),
        }),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ branchId }]),
      merchantBranch: { findMany: branchFindMany },
      category: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    return {
      service: new CustomerCatalogService(
        prisma,
        new ConfigService(configuration),
        new BranchHoursService(),
      ),
      branchFindMany,
    };
  }
});
