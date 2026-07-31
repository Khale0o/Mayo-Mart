import { Prisma } from '../generated/prisma/client';
import { PricingEngineService } from './pricing-engine.service';

describe('PricingEngineService', () => {
  const engine = new PricingEngineService();

  it('uses decimal half-up rounding and a minimum-total adjustment', () => {
    const result = engine.calculate({
      distanceMeters: 2501,
      stopCount: 3,
      hasShoppingStop: true,
      rule: {
        baseFee: new Prisma.Decimal(10),
        includedDistanceMeters: 1000,
        perKilometerFee: new Prisma.Decimal(2.555),
        additionalStopFee: new Prisma.Decimal(3),
        shoppingServiceFee: new Prisma.Decimal(4),
        minimumCustomerTotal: new Prisma.Decimal(30),
      },
    });
    expect(result.distanceFee.toNumber()).toBe(3.84);
    expect(result.stopsFee.toNumber()).toBe(6);
    expect(result.shoppingFee.toNumber()).toBe(4);
    expect(result.minimumAdjustment.toNumber()).toBe(6.16);
    expect(result.total.toNumber()).toBe(30);
  });
});
