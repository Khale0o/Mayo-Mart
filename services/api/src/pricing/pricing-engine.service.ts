import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';

export interface PriceComponents {
  baseFee: Prisma.Decimal;
  distanceFee: Prisma.Decimal;
  stopsFee: Prisma.Decimal;
  shoppingFee: Prisma.Decimal;
  waitingFee: Prisma.Decimal;
  minimumAdjustment: Prisma.Decimal;
  total: Prisma.Decimal;
}

interface PricingInput {
  distanceMeters: number;
  stopCount: number;
  hasShoppingStop: boolean;
  rule: {
    baseFee: Prisma.Decimal;
    includedDistanceMeters: number;
    perKilometerFee: Prisma.Decimal;
    additionalStopFee: Prisma.Decimal;
    shoppingServiceFee: Prisma.Decimal;
    minimumCustomerTotal: Prisma.Decimal;
  };
}

const money = (value: Prisma.Decimal): Prisma.Decimal =>
  value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

@Injectable()
export class PricingEngineService {
  public calculate(input: PricingInput): PriceComponents {
    const billableMeters = Math.max(0, input.distanceMeters - input.rule.includedDistanceMeters);
    const baseFee = money(input.rule.baseFee);
    const distanceFee = money(
      input.rule.perKilometerFee.mul(new Prisma.Decimal(billableMeters).div(1000)),
    );
    const stopsFee = money(input.rule.additionalStopFee.mul(Math.max(0, input.stopCount - 1)));
    const shoppingFee = input.hasShoppingStop
      ? money(input.rule.shoppingServiceFee)
      : new Prisma.Decimal(0);
    const waitingFee = new Prisma.Decimal(0);
    const subtotal = baseFee.add(distanceFee).add(stopsFee).add(shoppingFee);
    const minimumAdjustment = money(
      Prisma.Decimal.max(new Prisma.Decimal(0), input.rule.minimumCustomerTotal.sub(subtotal)),
    );
    return {
      baseFee,
      distanceFee,
      stopsFee,
      shoppingFee,
      waitingFee,
      minimumAdjustment,
      total: money(subtotal.add(minimumAdjustment)),
    };
  }
}
