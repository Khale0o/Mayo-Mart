import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { PrismaService } from '../database/prisma.service';
import { OrderStateService } from '../orders/order-state.service';
import { OutboxService } from '../outbox/outbox.service';
import { FakePaymentProviderService } from './fake-payment-provider.service';
import { LedgerService } from './ledger.service';
import { FakePaymentScenario } from './payment.dto';
import { PAYMENT_PROVIDER } from './payment-provider';
import { PaymentsService } from './payments.service';

describe('PaymentsService simulator safety', () => {
  it.each([
    ['development', 'FAKE', false],
    ['development', 'UNSUPPORTED', true],
    ['production', 'FAKE', true],
  ])(
    'rejects simulator access for NODE_ENV=%s provider=%s enabled=%s',
    async (nodeEnv, provider, enabled) => {
      const moduleRef = await Test.createTestingModule({
        providers: [
          PaymentsService,
          FakePaymentProviderService,
          { provide: PrismaService, useValue: {} },
          { provide: OrderStateService, useValue: {} },
          { provide: LedgerService, useValue: {} },
          { provide: OutboxService, useValue: {} },
          {
            provide: ConfigService,
            useValue: {
              get: (key: string): unknown =>
                ({
                  NODE_ENV: nodeEnv,
                  PAYMENT_PROVIDER: provider,
                  PAYMENT_FAKE_SIMULATOR_ENABLED: enabled,
                })[key],
            },
          },
          { provide: PAYMENT_PROVIDER, useExisting: FakePaymentProviderService },
        ],
      }).compile();

      await expect(
        moduleRef
          .get(PaymentsService)
          .simulate(
            '00000000-0000-4000-8000-000000000001',
            '00000000-0000-4000-8000-000000000002',
            FakePaymentScenario.SUCCESS,
          ),
      ).rejects.toMatchObject({ status: 403 });
    },
  );
});
