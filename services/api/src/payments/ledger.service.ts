import { Injectable } from '@nestjs/common';
import type { LedgerAccount, Prisma } from '../generated/prisma/client';

@Injectable()
export class LedgerService {
  public async postCapture(
    tx: Prisma.TransactionClient,
    sourceReference: string,
    currency: string,
    amount: Prisma.Decimal,
  ): Promise<void> {
    await this.post(tx, 'PAYMENT_CAPTURED', 'PaymentIntent', sourceReference, currency, amount, {
      debit: 'PAYMENT_PROVIDER_CLEARING',
      credit: 'CUSTOMER_FUNDS_HELD',
      description: 'Customer payment captured into held funds',
    });
  }

  public async postRefund(
    tx: Prisma.TransactionClient,
    sourceReference: string,
    currency: string,
    amount: Prisma.Decimal,
  ): Promise<void> {
    await this.post(tx, 'PAYMENT_REFUNDED', 'Refund', sourceReference, currency, amount, {
      debit: 'CUSTOMER_FUNDS_HELD',
      credit: 'PAYMENT_PROVIDER_CLEARING',
      description: 'Held customer funds returned through provider clearing',
    });
  }

  private async post(
    tx: Prisma.TransactionClient,
    eventType: string,
    sourceType: string,
    sourceReference: string,
    currency: string,
    amount: Prisma.Decimal,
    entry: {
      debit: 'PAYMENT_PROVIDER_CLEARING' | 'CUSTOMER_FUNDS_HELD';
      credit: 'PAYMENT_PROVIDER_CLEARING' | 'CUSTOMER_FUNDS_HELD';
      description: string;
    },
  ): Promise<void> {
    const debit = await this.account(tx, entry.debit, currency);
    const credit = await this.account(tx, entry.credit, currency);
    await tx.ledgerJournal.create({
      data: {
        eventType,
        sourceType,
        sourceReference,
        currency,
        description: entry.description,
        postings: {
          create: [
            { accountId: debit.id, direction: 'DEBIT', amount },
            { accountId: credit.id, direction: 'CREDIT', amount },
          ],
        },
      },
    });
  }

  private account(
    tx: Prisma.TransactionClient,
    code: 'PAYMENT_PROVIDER_CLEARING' | 'CUSTOMER_FUNDS_HELD',
    currency: string,
  ): Promise<LedgerAccount> {
    const clearing = code === 'PAYMENT_PROVIDER_CLEARING';
    return tx.ledgerAccount.upsert({
      where: { code_currency: { code, currency } },
      create: {
        code,
        currency,
        name: clearing ? 'Payment provider clearing' : 'Customer funds held',
        accountType: clearing ? 'ASSET' : 'LIABILITY',
        normalBalance: clearing ? 'DEBIT' : 'CREDIT',
      },
      update: {},
    });
  }
}
