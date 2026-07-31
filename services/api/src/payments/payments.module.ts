import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OrdersModule } from '../orders/orders.module';
import { AdminRefundsController } from './admin-refunds.controller';
import { CustomerPaymentsController } from './customer-payments.controller';
import { FakePaymentProviderService } from './fake-payment-provider.service';
import { LedgerService } from './ledger.service';
import { PAYMENT_PROVIDER } from './payment-provider';
import { PaymentsService } from './payments.service';

@Module({
  imports: [AuthModule, OrdersModule],
  controllers: [CustomerPaymentsController, AdminRefundsController],
  providers: [
    PaymentsService,
    LedgerService,
    FakePaymentProviderService,
    { provide: PAYMENT_PROVIDER, useExisting: FakePaymentProviderService },
  ],
})
export class PaymentsModule {}
