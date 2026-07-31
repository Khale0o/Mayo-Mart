import { createHash, randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../database/prisma.service';
import { Prisma, type PaymentIntent, type Refund } from '../generated/prisma/client';
import { OrderStateService } from '../orders/order-state.service';
import { OutboxService } from '../outbox/outbox.service';
import { FakePaymentProviderService } from './fake-payment-provider.service';
import { LedgerService } from './ledger.service';
import { type CreateRefundDto, FakePaymentScenario } from './payment.dto';
import {
  PAYMENT_PROVIDER,
  type NormalizedProviderEvent,
  type PaymentProvider,
  type ProviderPaymentState,
} from './payment-provider';

export interface PaymentResponse {
  id: string;
  orderId: string;
  provider: string;
  currency: string;
  amount: number;
  status: string;
  failureCode: string | null;
  safeFailureMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
}

export interface RefundResponse {
  id: string;
  orderId: string;
  amount: number;
  currency: string;
  reason: string;
  status: string;
  createdAt: Date;
  completedAt: Date | null;
}

@Injectable()
export class PaymentsService {
  public constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly states: OrderStateService,
    private readonly ledger: LedgerService,
    private readonly outbox: OutboxService,
    private readonly fakeProvider: FakePaymentProviderService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  public async create(
    userId: string,
    orderId: string,
    idempotencyKey: string,
  ): Promise<PaymentResponse> {
    this.assertKey(idempotencyKey);
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerUserId: userId },
      include: { quotes: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'AWAITING_PAYMENT' || order.paymentStatus !== 'PENDING') {
      throw new ConflictException('Order is not eligible for payment');
    }
    const quote = order.quotes[0];
    if (!quote) throw new ConflictException('Confirmed quote not found');
    const fingerprint = this.fingerprint(orderId, quote.amountDue.toFixed(2), quote.currency);
    const existing = await this.prisma.paymentIntent.findUnique({
      where: { customerUserId_idempotencyKey: { customerUserId: userId, idempotencyKey } },
    });
    if (existing) {
      if (existing.requestFingerprint !== fingerprint) {
        throw new ConflictException('Idempotency key was already used for a different request');
      }
      return this.paymentResponse(existing);
    }
    const active = await this.prisma.paymentIntent.findFirst({
      where: {
        orderId,
        status: {
          in: [
            'REQUIRES_PAYMENT_METHOD',
            'REQUIRES_ACTION',
            'PROCESSING',
            'SUCCEEDED',
            'PARTIALLY_REFUNDED',
            'REFUNDED',
          ],
        },
      },
    });
    if (active) throw new ConflictException('Order already has an active payment intent');

    const internalId = randomUUID();
    const providerResult = await this.provider.createIntent({
      internalIntentId: internalId,
      amount: quote.amountDue.toFixed(2),
      currency: quote.currency,
      idempotencyKey,
    });
    try {
      const intent = await this.prisma.paymentIntent.create({
        data: {
          id: internalId,
          orderId,
          customerUserId: userId,
          provider: this.provider.name,
          providerIntentReference: providerResult.reference,
          idempotencyKey,
          requestFingerprint: fingerprint,
          currency: quote.currency,
          amount: quote.amountDue,
          status: providerResult.state,
          failureCode: providerResult.safeErrorCode,
          safeFailureMessage: providerResult.safeErrorMessage,
          attempts: {
            create: {
              providerAttemptReference: providerResult.attemptReference,
              status:
                providerResult.state === 'REQUIRES_PAYMENT_METHOD'
                  ? 'PENDING'
                  : providerResult.state,
            },
          },
        },
      });
      return this.paymentResponse(intent);
    } catch (error) {
      if (this.isUnique(error)) {
        const winner = await this.prisma.paymentIntent.findUnique({
          where: { customerUserId_idempotencyKey: { customerUserId: userId, idempotencyKey } },
        });
        if (winner?.requestFingerprint === fingerprint) return this.paymentResponse(winner);
        const activeWinner = await this.prisma.paymentIntent.findFirst({
          where: {
            orderId,
            status: {
              in: [
                'REQUIRES_PAYMENT_METHOD',
                'REQUIRES_ACTION',
                'PROCESSING',
                'SUCCEEDED',
                'PARTIALLY_REFUNDED',
                'REFUNDED',
              ],
            },
          },
        });
        if (activeWinner) {
          throw new ConflictException('Order already has an active payment intent');
        }
        throw new ConflictException('Payment intent creation conflicted with another request');
      }
      throw error;
    }
  }

  public async get(userId: string, orderId: string): Promise<PaymentResponse> {
    await this.assertOrderOwner(userId, orderId);
    const intent = await this.prisma.paymentIntent.findFirst({
      where: { orderId, customerUserId: userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    if (!intent) throw new NotFoundException('Payment not found');
    return this.paymentResponse(intent);
  }

  public async cancel(userId: string, orderId: string): Promise<PaymentResponse> {
    const intent = await this.prisma.paymentIntent.findFirst({
      where: { orderId, customerUserId: userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    if (!intent) {
      await this.assertOrderOwner(userId, orderId);
      throw new NotFoundException('Payment not found');
    }
    if (['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(intent.status)) {
      throw new ConflictException('Captured payment cannot be cancelled');
    }
    if (intent.status === 'CANCELLED') return this.paymentResponse(intent);
    if (!intent.providerIntentReference) throw new ConflictException('Provider payment is missing');
    await this.provider.cancelIntent(intent.providerIntentReference);
    const changed = await this.prisma.paymentIntent.updateMany({
      where: {
        id: intent.id,
        status: {
          in: ['REQUIRES_PAYMENT_METHOD', 'REQUIRES_ACTION', 'PROCESSING', 'FAILED'],
        },
      },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });
    const cancelled = await this.prisma.paymentIntent.findUniqueOrThrow({
      where: { id: intent.id },
    });
    if (changed.count !== 1 && cancelled.status !== 'CANCELLED') {
      throw new ConflictException('Payment state changed while cancellation was in progress');
    }
    return this.paymentResponse(cancelled);
  }

  public async simulate(
    userId: string,
    orderId: string,
    scenario: FakePaymentScenario,
    eventId?: string,
  ): Promise<PaymentResponse> {
    const simulatorEnabled = this.config.get<boolean | string>('PAYMENT_FAKE_SIMULATOR_ENABLED');
    if (
      this.config.get<string>('NODE_ENV') === 'production' ||
      this.config.get<string>('PAYMENT_PROVIDER') !== 'FAKE' ||
      (simulatorEnabled !== true && simulatorEnabled !== 'true')
    ) {
      throw new ForbiddenException('Payment simulator is disabled');
    }
    const intent = await this.prisma.paymentIntent.findFirst({
      where: { orderId, customerUserId: userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    if (!intent?.providerIntentReference) throw new NotFoundException('Payment not found');
    const state: ProviderPaymentState =
      scenario === FakePaymentScenario.SUCCESS
        ? 'SUCCEEDED'
        : scenario === FakePaymentScenario.FAILURE
          ? 'FAILED'
          : scenario === FakePaymentScenario.REQUIRES_ACTION
            ? 'REQUIRES_ACTION'
            : 'PROCESSING';
    const normalized = this.fakeProvider.event(
      intent.providerIntentReference,
      state,
      eventId ?? randomUUID(),
    );
    await this.processProviderEvent(await this.provider.parseAndVerifyEvent(normalized));
    return this.get(userId, orderId);
  }

  public async processProviderEvent(event: NormalizedProviderEvent): Promise<void> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await this.prisma.$transaction(
          async (tx) => {
            const prior = await tx.paymentProviderEvent.findUnique({
              where: {
                provider_providerEventId: {
                  provider: event.provider,
                  providerEventId: event.eventId,
                },
              },
            });
            if (prior?.processingStatus === 'PROCESSED') return;
            const inbox =
              prior ??
              (await tx.paymentProviderEvent.create({
                data: {
                  provider: event.provider,
                  providerEventId: event.eventId,
                  eventType: event.eventType,
                  providerPaymentReference: event.paymentReference,
                  payload: event.safeMetadata,
                  processingStatus: 'PROCESSING',
                },
              }));
            if (event.eventType.startsWith('refund.')) {
              const refundId = event.safeMetadata?.refundId;
              const reference = event.safeMetadata?.refundReference;
              if (
                !refundId ||
                !reference ||
                !['PROCESSING', 'SUCCEEDED', 'FAILED'].includes(event.state)
              ) {
                throw new BadRequestException('Invalid normalized refund event');
              }
              await this.completeRefundInTransaction(tx, refundId, {
                reference,
                state: event.state as 'PROCESSING' | 'SUCCEEDED' | 'FAILED',
              });
              await tx.paymentProviderEvent.update({
                where: { id: inbox.id },
                data: { processingStatus: 'PROCESSED', processedAt: new Date() },
              });
              return;
            }
            const intent = await tx.paymentIntent.findFirst({
              where: {
                provider: event.provider,
                providerIntentReference: event.paymentReference,
              },
            });
            if (!intent) throw new NotFoundException('Provider payment reference not found');
            if (event.state === 'SUCCEEDED') {
              const changed = await tx.paymentIntent.updateMany({
                where: {
                  id: intent.id,
                  status: { notIn: ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
                },
                data: {
                  status: 'SUCCEEDED',
                  confirmedAt: new Date(),
                  failureCode: null,
                  safeFailureMessage: null,
                },
              });
              if (changed.count === 1) {
                const order = await tx.order.findUniqueOrThrow({ where: { id: intent.orderId } });
                if (order.status !== 'AWAITING_PAYMENT' || order.paymentStatus !== 'PENDING') {
                  throw new ConflictException('Order is no longer eligible for payment capture');
                }
                await tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'PAID' } });
                await this.states.transition(
                  tx,
                  order.id,
                  'AWAITING_PAYMENT',
                  'PAYMENT_CONFIRMED',
                  null,
                );
                await this.ledger.postCapture(tx, intent.id, intent.currency, intent.amount);
                await this.outbox.write(tx, {
                  eventType: 'ORDER_PAYMENT_CONFIRMED',
                  aggregateType: 'Order',
                  aggregateId: order.id,
                  deduplicationKey: `order-payment-confirmed:${order.id}`,
                  payload: { orderId: order.id },
                });
              }
            } else if (event.state === 'FAILED') {
              await tx.paymentIntent.update({
                where: { id: intent.id },
                data: {
                  status: 'FAILED',
                  failureCode: 'PAYMENT_FAILED',
                  safeFailureMessage: 'Payment could not be completed',
                },
              });
              await tx.order.updateMany({
                where: { id: intent.orderId, status: 'AWAITING_PAYMENT' },
                data: { paymentStatus: 'PENDING' },
              });
            } else {
              await tx.paymentIntent.update({
                where: { id: intent.id },
                data: { status: event.state },
              });
            }
            await tx.paymentProviderEvent.update({
              where: { id: inbox.id },
              data: { processingStatus: 'PROCESSED', processedAt: new Date() },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
        return;
      } catch (error) {
        if (!this.isUnique(error) && !this.isSerialization(error)) throw error;
        const processed = await this.prisma.paymentProviderEvent.findUnique({
          where: {
            provider_providerEventId: {
              provider: event.provider,
              providerEventId: event.eventId,
            },
          },
        });
        if (processed?.processingStatus === 'PROCESSED') return;
        if (attempt === 2) {
          throw new ConflictException('Provider event conflicted with concurrent processing');
        }
      }
    }
  }

  public async requestRefund(
    actorUserId: string,
    orderId: string,
    idempotencyKey: string,
    body: CreateRefundDto,
  ): Promise<RefundResponse> {
    this.assertKey(idempotencyKey);
    const amount = new Prisma.Decimal(body.amount).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    let refund: Refund;
    try {
      refund = await this.prisma.$transaction(
        async (tx) => {
          const existing = await tx.refund.findUnique({
            where: {
              requestedByUserId_idempotencyKey: { requestedByUserId: actorUserId, idempotencyKey },
            },
          });
          if (existing) {
            if (
              existing.orderId !== orderId ||
              !existing.amount.equals(amount) ||
              existing.reason !== body.reason
            ) {
              throw new ConflictException('Idempotency key was already used for another refund');
            }
            return existing;
          }
          const intent = await tx.paymentIntent.findFirst({
            where: {
              orderId,
              status: { in: ['SUCCEEDED', 'PARTIALLY_REFUNDED'] },
            },
            orderBy: { confirmedAt: 'desc' },
          });
          if (!intent) throw new ConflictException('Order has no captured payment');
          const reserved = await tx.refund.aggregate({
            where: {
              paymentIntentId: intent.id,
              status: { in: ['PENDING', 'PROCESSING', 'SUCCEEDED'] },
            },
            _sum: { amount: true },
          });
          if (amount.add(reserved._sum.amount ?? 0).greaterThan(intent.amount)) {
            throw new ConflictException('Refund exceeds the remaining captured amount');
          }
          const created = await tx.refund.create({
            data: {
              paymentIntentId: intent.id,
              orderId,
              amount,
              currency: intent.currency,
              reason: body.reason,
              requestedByUserId: actorUserId,
              idempotencyKey,
            },
          });
          await tx.auditLog.create({
            data: {
              actorUserId,
              action: 'refund.requested',
              entityType: 'Refund',
              entityId: created.id,
              afterData: { amount: amount.toFixed(2), currency: intent.currency },
            },
          });
          return created;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (this.isSerialization(error)) {
        throw new ConflictException('Refund conflicted with another request');
      }
      throw error;
    }
    if (refund.status !== 'PENDING') return this.refundResponse(refund);
    const intent = await this.prisma.paymentIntent.findUniqueOrThrow({
      where: { id: refund.paymentIntentId },
    });
    if (!intent.providerIntentReference) throw new ConflictException('Provider payment is missing');
    const result = await this.provider.requestRefund({
      internalRefundId: refund.id,
      paymentReference: intent.providerIntentReference,
      amount: refund.amount.toFixed(2),
      currency: refund.currency,
      idempotencyKey,
    });
    return this.completeRefund(refund.id, result);
  }

  public async listRefunds(orderId: string): Promise<RefundResponse[]> {
    const rows = await this.prisma.refund.findMany({
      where: { orderId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map((refund) => this.refundResponse(refund));
  }

  private async completeRefund(
    refundId: string,
    result: Awaited<ReturnType<PaymentProvider['requestRefund']>>,
  ): Promise<RefundResponse> {
    const refund = await this.prisma.$transaction(
      (tx) => this.completeRefundInTransaction(tx, refundId, result),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return this.refundResponse(refund);
  }

  private async completeRefundInTransaction(
    tx: Prisma.TransactionClient,
    refundId: string,
    result: Awaited<ReturnType<PaymentProvider['requestRefund']>>,
  ): Promise<Refund> {
    const current = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    if (current.status !== 'PENDING' && current.status !== 'PROCESSING') return current;
    if (result.state === 'FAILED') {
      const failed = await tx.refund.update({
        where: { id: refundId },
        data: {
          status: 'FAILED',
          providerRefundReference: result.reference,
          completedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: current.requestedByUserId,
          action: 'refund.failed',
          entityType: 'Refund',
          entityId: current.id,
          afterData: { errorCode: result.safeErrorCode ?? 'REFUND_FAILED' },
        },
      });
      return failed;
    }
    if (result.state === 'PROCESSING') {
      return tx.refund.update({
        where: { id: refundId },
        data: { status: 'PROCESSING', providerRefundReference: result.reference },
      });
    }
    const intent = await tx.paymentIntent.findUniqueOrThrow({
      where: { id: current.paymentIntentId },
    });
    const prior = await tx.refund.aggregate({
      where: { paymentIntentId: intent.id, status: 'SUCCEEDED', id: { not: current.id } },
      _sum: { amount: true },
    });
    const refunded = current.amount.add(prior._sum.amount ?? 0);
    if (refunded.greaterThan(intent.amount)) {
      throw new ConflictException('Refund exceeds captured amount');
    }
    const full = refunded.equals(intent.amount);
    const succeeded = await tx.refund.update({
      where: { id: current.id },
      data: {
        status: 'SUCCEEDED',
        providerRefundReference: result.reference,
        completedAt: new Date(),
      },
    });
    await tx.paymentIntent.update({
      where: { id: intent.id },
      data: { status: full ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
    });
    const order = await tx.order.findUniqueOrThrow({ where: { id: current.orderId } });
    await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: full ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
    });
    if (order.status === 'PAYMENT_CONFIRMED') {
      await this.states.transition(
        tx,
        order.id,
        'PAYMENT_CONFIRMED',
        'REFUND_PENDING',
        current.requestedByUserId,
      );
      await this.states.transition(
        tx,
        order.id,
        'REFUND_PENDING',
        full ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        current.requestedByUserId,
      );
    } else if (order.status === 'PARTIALLY_REFUNDED' && full) {
      await this.states.transition(
        tx,
        order.id,
        'PARTIALLY_REFUNDED',
        'REFUNDED',
        current.requestedByUserId,
      );
    }
    await this.ledger.postRefund(tx, current.id, current.currency, current.amount);
    await tx.auditLog.create({
      data: {
        actorUserId: current.requestedByUserId,
        action: full ? 'refund.succeeded.full' : 'refund.succeeded.partial',
        entityType: 'Refund',
        entityId: current.id,
        afterData: { amount: current.amount.toFixed(2), currency: current.currency },
      },
    });
    return succeeded;
  }

  private async assertOrderOwner(userId: string, orderId: string): Promise<void> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerUserId: userId },
      select: { id: true },
    });
    if (!order) throw new NotFoundException('Order not found');
  }

  private assertKey(key: string): void {
    if (key.trim() !== key || key.length < 8 || key.length > 160) {
      throw new BadRequestException('Idempotency-Key must contain 8 to 160 characters');
    }
  }

  private fingerprint(orderId: string, amount: string, currency: string): string {
    return createHash('sha256').update(`${orderId}|${amount}|${currency}`).digest('hex');
  }

  private isUnique(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private isSerialization(error: unknown): boolean {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return true;
    }
    if (!error || typeof error !== 'object' || !('cause' in error)) return false;
    const cause = error.cause;
    if (!cause || typeof cause !== 'object') return false;
    return (
      ('originalCode' in cause && cause.originalCode === '40001') ||
      ('kind' in cause && cause.kind === 'TransactionWriteConflict')
    );
  }

  private paymentResponse(intent: PaymentIntent): PaymentResponse {
    return {
      id: intent.id,
      orderId: intent.orderId,
      provider: intent.provider,
      currency: intent.currency,
      amount: intent.amount.toNumber(),
      status: intent.status,
      failureCode: intent.failureCode,
      safeFailureMessage: intent.safeFailureMessage,
      createdAt: intent.createdAt,
      updatedAt: intent.updatedAt,
      confirmedAt: intent.confirmedAt,
      cancelledAt: intent.cancelledAt,
    };
  }

  private refundResponse(refund: Refund): RefundResponse {
    return {
      id: refund.id,
      orderId: refund.orderId,
      amount: refund.amount.toNumber(),
      currency: refund.currency,
      reason: refund.reason,
      status: refund.status,
      createdAt: refund.createdAt,
      completedAt: refund.completedAt,
    };
  }
}
