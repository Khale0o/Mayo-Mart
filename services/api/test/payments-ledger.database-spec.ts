import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { FirebaseTokenVerifier } from '../src/auth/firebase-token-verifier.service';
import { TOKEN_VERIFIER, type TokenIdentity, type TokenVerifier } from '../src/auth/token-verifier';
import { PrismaService } from '../src/database/prisma.service';
import type { UserRole } from '../src/generated/prisma/enums';
import { FakePaymentProviderService } from '../src/payments/fake-payment-provider.service';
import { PaymentsService } from '../src/payments/payments.service';

class FakeTokenVerifier implements TokenVerifier {
  public readonly identities = new Map<string, TokenIdentity>();
  public verify(token: string): Promise<TokenIdentity> {
    const identity = this.identities.get(token);
    return identity ? Promise.resolve(identity) : Promise.reject(new Error('invalid token'));
  }
}

interface TestUser {
  id: string;
  token: string;
}
interface IdBody {
  id: string;
}
interface OrderBody extends IdBody {
  status: string;
  paymentStatus: string;
  quotedTotal: number;
}
interface QuoteBody {
  serviceSubtotal: number;
  estimatedPurchaseReserve: number;
  amountDue: number;
}
interface PaymentBody extends IdBody {
  orderId: string;
  amount: number;
  currency: string;
  status: string;
}
interface RefundBody extends IdBody {
  amount: number;
  status: string;
}

describe('Phase 3A payments and ledger', () => {
  const verifier = new FakeTokenVerifier();
  const userIds: string[] = [];
  const zoneId = randomUUID();
  const originalSimulator = process.env.PAYMENT_FAKE_SIMULATOR_ENABLED;
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let payments: PaymentsService;
  let fakeProvider: FakePaymentProviderService;

  const body = <T>(response: request.Response): T => response.body as T;
  const auth = (user: TestUser): { Authorization: string } => ({
    Authorization: `Bearer ${user.token}`,
  });
  const createUser = async (role: UserRole = 'CUSTOMER'): Promise<TestUser> => {
    const uniqueId = randomUUID();
    const identity: Required<TokenIdentity> = {
      provider: 'FIREBASE',
      subject: `phase3a-subject-${uniqueId}`,
      phoneNumber: `+1888${uniqueId.replace(/\D/g, '').slice(0, 10).padEnd(10, '0')}`,
    };
    const user = await prisma.user.create({
      data: {
        phone: identity.phoneNumber,
        authProvider: identity.provider,
        authSubject: identity.subject,
        role,
        customerProfile:
          role === 'CUSTOMER' || role === 'RUNNER'
            ? { create: { fullName: 'Payment Customer' } }
            : undefined,
        runnerProfile:
          role === 'RUNNER'
            ? { create: { fullName: 'Payment Runner', approvalStatus: 'APPROVED' } }
            : undefined,
      },
    });
    const token = `phase3a-token-${uniqueId}`;
    verifier.identities.set(token, identity);
    userIds.push(user.id);
    return { id: user.id, token };
  };
  const draft = (purchase = true): object => ({
    deliveryFormattedAddress: 'Payment delivery',
    deliveryLatitude: 31.2,
    deliveryLongitude: 31.2,
    stops: [
      {
        sequence: 1,
        taskType: purchase ? 'PURCHASE' : 'DOCUMENT',
        title: 'Payment stop',
        formattedAddress: 'Covered stop',
        latitude: 31.1,
        longitude: 31.1,
        ...(purchase
          ? {
              estimatedPurchaseAmount: 25.55,
              items: [{ name: 'Item', quantity: 2, estimatedAmount: 99 }],
            }
          : {}),
      },
    ],
  });
  const readyOrder = async (
    user: TestUser,
    purchase = true,
  ): Promise<{
    order: OrderBody;
    quote: QuoteBody;
  }> => {
    const created = await request(server)
      .post('/v1/customer/orders')
      .set(auth(user))
      .send(draft(purchase))
      .expect(201);
    const orderId = body<OrderBody>(created).id;
    const quoted = await request(server)
      .post(`/v1/customer/orders/${orderId}/quote`)
      .set(auth(user))
      .send({})
      .expect(201);
    const confirmed = await request(server)
      .post(`/v1/customer/orders/${orderId}/quote/confirm`)
      .set(auth(user))
      .send({})
      .expect(201);
    return { order: body<OrderBody>(confirmed), quote: body<QuoteBody>(quoted) };
  };
  const createPayment = (
    user: TestUser,
    orderId: string,
    key = `payment-${randomUUID()}`,
  ): request.Test =>
    request(server)
      .post(`/v1/customer/orders/${orderId}/payments`)
      .set(auth(user))
      .set('Idempotency-Key', key)
      .send({});
  const simulate = (
    user: TestUser,
    orderId: string,
    scenario: 'SUCCESS' | 'FAILURE' | 'PROCESSING' | 'REQUIRES_ACTION',
    eventId = randomUUID(),
  ): request.Test =>
    request(server)
      .post(`/v1/customer/orders/${orderId}/payment/simulate`)
      .set(auth(user))
      .send({ scenario, eventId });

  beforeAll(async () => {
    process.env.PAYMENT_FAKE_SIMULATOR_ENABLED = 'true';
    process.env.PAYMENT_PROVIDER = 'FAKE';
    process.env.NODE_ENV = 'test';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue(verifier)
      .overrideProvider(FirebaseTokenVerifier)
      .useValue({})
      .overrideProvider(ConfigService)
      .useValue({
        get: (key: string, fallback?: unknown): unknown =>
          ({
            DATABASE_URL: process.env.DATABASE_URL,
            REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
            NODE_ENV: 'test',
            PAYMENT_PROVIDER: 'FAKE',
            PAYMENT_FAKE_SIMULATOR_ENABLED: true,
            LOG_LEVEL: 'silent',
          })[key] ?? fallback,
        getOrThrow: (key: string): string => {
          const value = {
            DATABASE_URL: process.env.DATABASE_URL,
            REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
          }[key];
          if (!value) throw new Error(`Missing test configuration: ${key}`);
          return value;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(
      new ValidationPipe({
        forbidNonWhitelisted: true,
        transform: true,
        whitelist: true,
      }),
    );
    await app.init();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    payments = app.get(PaymentsService);
    fakeProvider = app.get(FakePaymentProviderService);
    await prisma.$executeRaw`
      INSERT INTO "service_zones" ("id", "name", "status", "boundary", "updated_at")
      VALUES (${zoneId}::uuid, ${`Phase 3A Zone ${zoneId}`}, 'ACTIVE',
        ST_Multi(ST_GeomFromText('POLYGON((30 30, 32 30, 32 32, 30 32, 30 30))', 4326)),
        CURRENT_TIMESTAMP)
    `;
    const activeRule = await prisma.pricingRule.findFirst({
      where: {
        currency: 'EGP',
        status: 'ACTIVE',
        effectiveFrom: { lte: new Date() },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
      },
      select: { id: true },
    });
    if (!activeRule)
      throw new Error('Focused payment tests require the development pricing fixture');
  });

  afterAll(async () => {
    if (!prisma || !app) {
      if (originalSimulator === undefined) delete process.env.PAYMENT_FAKE_SIMULATOR_ENABLED;
      else process.env.PAYMENT_FAKE_SIMULATOR_ENABLED = originalSimulator;
      return;
    }
    const triggerProtectedTables = [
      'ledger_postings',
      'ledger_journals',
      'order_quotes',
      'order_status_history',
      'audit_logs',
    ];
    try {
      const orders = await prisma.order.findMany({
        where: { customerUserId: { in: userIds } },
        select: { id: true },
      });
      const orderIds = orders.map((order) => order.id);
      const intents = await prisma.paymentIntent.findMany({
        where: { customerUserId: { in: userIds } },
        select: { id: true, providerIntentReference: true },
      });
      const refunds = await prisma.refund.findMany({
        where: { requestedByUserId: { in: userIds } },
        select: { id: true },
      });
      const providerReferences = intents
        .map(({ providerIntentReference }) => providerIntentReference)
        .filter((reference): reference is string => reference !== null);
      const journals = await prisma.ledgerJournal.findMany({
        where: {
          OR: [
            { sourceType: 'PaymentIntent', sourceReference: { in: intents.map(({ id }) => id) } },
            { sourceType: 'Refund', sourceReference: { in: refunds.map(({ id }) => id) } },
          ],
        },
        select: { id: true },
      });

      for (const table of triggerProtectedTables) {
        await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER USER`);
      }
      await prisma.ledgerPosting.deleteMany({
        where: { journalId: { in: journals.map(({ id }) => id) } },
      });
      await prisma.ledgerJournal.deleteMany({
        where: { id: { in: journals.map(({ id }) => id) } },
      });
      await prisma.paymentProviderEvent.deleteMany({
        where: {
          providerPaymentReference: {
            in: providerReferences,
          },
        },
      });
      await prisma.refund.deleteMany({ where: { requestedByUserId: { in: userIds } } });
      await prisma.paymentAttempt.deleteMany({
        where: { paymentIntent: { customerUserId: { in: userIds } } },
      });
      await prisma.paymentIntent.deleteMany({ where: { customerUserId: { in: userIds } } });
      await prisma.outboxEvent.deleteMany({
        where: { aggregateType: 'Order', aggregateId: { in: orderIds } },
      });
      await prisma.orderQuote.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } });
      await prisma.runnerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.$executeRaw`DELETE FROM "service_zones" WHERE "id" = ${zoneId}::uuid`;
    } finally {
      for (const table of triggerProtectedTables) {
        await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER USER`);
      }
      await app.close();
      if (originalSimulator === undefined) delete process.env.PAYMENT_FAKE_SIMULATOR_ENABLED;
      else process.env.PAYMENT_FAKE_SIMULATOR_ENABLED = originalSimulator;
    }
  });

  it('uses server-owned funding and correct quote-confirmation payment semantics', async () => {
    const customer = await createUser();
    const purchased = await readyOrder(customer);
    expect(purchased.quote.estimatedPurchaseReserve).toBe(25.55);
    expect(purchased.quote.amountDue).toBe(
      purchased.quote.serviceSubtotal + purchased.quote.estimatedPurchaseReserve,
    );
    expect(purchased.order).toMatchObject({
      status: 'AWAITING_PAYMENT',
      paymentStatus: 'PENDING',
      quotedTotal: purchased.quote.amountDue,
    });
    expect(purchased.quote.estimatedPurchaseReserve).not.toBe(124.55);
    const nonPurchase = await readyOrder(customer, false);
    expect(nonPurchase.quote.estimatedPurchaseReserve).toBe(0);
    await request(server)
      .post('/v1/customer/orders')
      .set(auth(customer))
      .send({ ...draft(), amountDue: 1, paymentStatus: 'PAID' })
      .expect(400);
  });

  it('enforces ownership, role boundaries, server-owned amount, and idempotent creation', async () => {
    const customer = await createUser();
    const other = await createUser();
    const admin = await createUser('ADMIN');
    const { order, quote } = await readyOrder(customer);
    const key = `same-${randomUUID()}`;
    const first = await createPayment(customer, order.id, key).expect(201);
    const repeated = await createPayment(customer, order.id, key).expect(201);
    expect(body<PaymentBody>(repeated).id).toBe(body<PaymentBody>(first).id);
    expect(body<PaymentBody>(first)).toMatchObject({
      amount: quote.amountDue,
      currency: 'EGP',
      status: 'REQUIRES_PAYMENT_METHOD',
    });
    await request(server)
      .post(`/v1/customer/orders/${order.id}/payments`)
      .set(auth(customer))
      .set('Idempotency-Key', `protected-${randomUUID()}`)
      .send({ amount: 1, currency: 'USD', status: 'SUCCEEDED', provider: 'REAL' })
      .expect(400);
    await request(server)
      .get(`/v1/customer/orders/${order.id}/payment`)
      .set(auth(other))
      .expect(404);
    await request(server)
      .get(`/v1/customer/orders/${order.id}/payment`)
      .set(auth(admin))
      .expect(403);
    const otherOrder = await readyOrder(customer, false);
    await createPayment(customer, otherOrder.order.id, key).expect(409);
  });

  it('allows approved runners and makes simultaneous payment creation converge', async () => {
    const runner = await createUser('RUNNER');
    const { order } = await readyOrder(runner);
    const key = `race-${randomUUID()}`;
    const responses = await Promise.all([
      createPayment(runner, order.id, key),
      createPayment(runner, order.id, key),
    ]);
    expect(responses.every((response) => response.status === 201)).toBe(true);
    expect(new Set(responses.map((response) => body<PaymentBody>(response).id)).size).toBe(1);
  });

  it('processes verified success once and creates one balanced capture journal', async () => {
    const customer = await createUser();
    const { order, quote } = await readyOrder(customer);
    const createdPayment = await createPayment(customer, order.id).expect(201);
    const payment = body<PaymentBody>(createdPayment);
    const eventId = randomUUID();
    const duplicateResults = await Promise.all([
      simulate(customer, order.id, 'SUCCESS', eventId),
      simulate(customer, order.id, 'SUCCESS', eventId),
    ]);
    expect(duplicateResults.every((result) => result.status === 201)).toBe(true);
    expect(body<PaymentBody>(duplicateResults[0]).status).toBe('SUCCEEDED');
    await simulate(customer, order.id, 'SUCCESS', eventId).expect(201);
    const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(updated).toMatchObject({ status: 'PAYMENT_CONFIRMED', paymentStatus: 'PAID' });
    await expect(
      prisma.orderStatusHistory.count({
        where: { orderId: order.id, newStatus: 'PAYMENT_CONFIRMED' },
      }),
    ).resolves.toBe(1);
    const outbox = await prisma.outboxEvent.findMany({
      where: {
        eventType: 'ORDER_PAYMENT_CONFIRMED',
        aggregateId: order.id,
      },
    });
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.payload).toEqual({ orderId: order.id });
    expect(JSON.stringify(outbox[0]?.payload)).not.toMatch(/payment|phone|token|latitude/i);
    const journal = await prisma.ledgerJournal.findUniqueOrThrow({
      where: {
        sourceType_sourceReference: {
          sourceType: 'PaymentIntent',
          sourceReference: payment.id,
        },
      },
      include: { postings: { include: { account: true } } },
    });
    expect(journal.postings).toHaveLength(2);
    expect(
      journal.postings.map((posting) => [
        posting.account.code,
        posting.direction,
        posting.amount.toNumber(),
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['PAYMENT_PROVIDER_CLEARING', 'DEBIT', quote.amountDue],
        ['CUSTOMER_FUNDS_HELD', 'CREDIT', quote.amountDue],
      ]),
    );
    await expect(
      prisma.ledgerPosting.updateMany({
        where: { journalId: journal.id },
        data: { amount: 1 },
      }),
    ).rejects.toThrow('ledger records are immutable');
    await request(server)
      .post(`/v1/customer/orders/${order.id}/payment/cancel`)
      .set(auth(customer))
      .send({})
      .expect(409);
  });

  it.each([
    ['FAILURE', 'FAILED'],
    ['PROCESSING', 'PROCESSING'],
    ['REQUIRES_ACTION', 'REQUIRES_ACTION'],
  ] as const)('handles %s without paid state or capture ledger', async (scenario, expected) => {
    const customer = await createUser();
    const { order } = await readyOrder(customer);
    const intent = await createPayment(customer, order.id).expect(201);
    await simulate(customer, order.id, scenario).expect(201);
    const current = await request(server)
      .get(`/v1/customer/orders/${order.id}/payment`)
      .set(auth(customer))
      .expect(200);
    expect(body<PaymentBody>(current).status).toBe(expected);
    const orderRow = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(orderRow).toMatchObject({ status: 'AWAITING_PAYMENT', paymentStatus: 'PENDING' });
    await expect(
      prisma.ledgerJournal.count({
        where: { sourceType: 'PaymentIntent', sourceReference: body<PaymentBody>(intent).id },
      }),
    ).resolves.toBe(0);
  });

  it('cancels only unpaid intents without cancelling the order or posting a journal', async () => {
    const customer = await createUser();
    const { order } = await readyOrder(customer);
    await createPayment(customer, order.id).expect(201);
    const cancelled = await request(server)
      .post(`/v1/customer/orders/${order.id}/payment/cancel`)
      .set(auth(customer))
      .send({})
      .expect(201);
    expect(body<PaymentBody>(cancelled).status).toBe('CANCELLED');
    const orderRow = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(orderRow).toMatchObject({ status: 'AWAITING_PAYMENT', paymentStatus: 'PENDING' });
  });

  it('keeps payment success and cancellation races financially consistent', async () => {
    const customer = await createUser();
    const { order } = await readyOrder(customer);
    const created = await createPayment(customer, order.id).expect(201);
    const [success, cancellation] = await Promise.all([
      simulate(customer, order.id, 'SUCCESS'),
      request(server)
        .post(`/v1/customer/orders/${order.id}/payment/cancel`)
        .set(auth(customer))
        .send({}),
    ]);
    expect([201, 409]).toContain(success.status);
    expect([201, 409]).toContain(cancellation.status);
    const intent = await prisma.paymentIntent.findUniqueOrThrow({
      where: { id: body<PaymentBody>(created).id },
    });
    const orderRow = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    const journals = await prisma.ledgerJournal.count({
      where: { sourceType: 'PaymentIntent', sourceReference: intent.id },
    });
    if (intent.status === 'SUCCEEDED') {
      expect(orderRow).toMatchObject({ status: 'PAYMENT_CONFIRMED', paymentStatus: 'PAID' });
      expect(journals).toBe(1);
    } else {
      expect(intent.status).toBe('CANCELLED');
      expect(orderRow).toMatchObject({ status: 'AWAITING_PAYMENT', paymentStatus: 'PENDING' });
      expect(journals).toBe(0);
    }
  });

  it('authorizes finance refunds and posts partial then full held-funds reversals', async () => {
    const customer = await createUser();
    const finance = await createUser('FINANCE');
    const { order, quote } = await readyOrder(customer);
    await createPayment(customer, order.id).expect(201);
    await simulate(customer, order.id, 'SUCCESS').expect(201);
    const partialAmount = 5;
    const partial = await request(server)
      .post(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(finance))
      .set('Idempotency-Key', `refund-${randomUUID()}`)
      .send({ amount: partialAmount, reason: 'Partial customer refund' })
      .expect(201);
    expect(body<RefundBody>(partial).status).toBe('SUCCEEDED');
    const remainder = Number((quote.amountDue - partialAmount).toFixed(2));
    const full = await request(server)
      .post(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(finance))
      .set('Idempotency-Key', `refund-${randomUUID()}`)
      .send({ amount: remainder, reason: 'Remaining customer refund' })
      .expect(201);
    expect(body<RefundBody>(full).status).toBe('SUCCEEDED');
    const intent = await prisma.paymentIntent.findFirstOrThrow({ where: { orderId: order.id } });
    const orderRow = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(intent.status).toBe('REFUNDED');
    expect(orderRow).toMatchObject({ status: 'REFUNDED', paymentStatus: 'REFUNDED' });
    const refundJournals = await prisma.ledgerJournal.findMany({
      where: { sourceType: 'Refund' },
      include: { postings: { include: { account: true } } },
    });
    expect(refundJournals).toHaveLength(2);
    expect(
      refundJournals
        .flatMap((journal) => journal.postings)
        .some(
          (posting) =>
            posting.account.code === 'CUSTOMER_FUNDS_HELD' && posting.direction === 'DEBIT',
        ),
    ).toBe(true);
    await request(server)
      .post(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(customer))
      .set('Idempotency-Key', `refund-${randomUUID()}`)
      .send({ amount: 1, reason: 'Not authorized' })
      .expect(403);
  });

  it('rejects over-refunds and failed refunds create no refund journal', async () => {
    const customer = await createUser();
    const admin = await createUser('SUPER_ADMIN');
    const { order, quote } = await readyOrder(customer);
    await createPayment(customer, order.id).expect(201);
    await simulate(customer, order.id, 'SUCCESS').expect(201);
    await request(server)
      .post(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(admin))
      .set('Idempotency-Key', `over-${randomUUID()}`)
      .send({ amount: Number((quote.amountDue + 0.01).toFixed(2)), reason: 'Too much' })
      .expect(409);
    const failed = await request(server)
      .post(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(admin))
      .set('Idempotency-Key', `fail-${randomUUID()}`)
      .send({ amount: 1, reason: 'Simulated provider failure' })
      .expect(201);
    expect(body<RefundBody>(failed).status).toBe('FAILED');
    await expect(
      prisma.ledgerJournal.count({
        where: { sourceType: 'Refund', sourceReference: body<RefundBody>(failed).id },
      }),
    ).resolves.toBe(0);
  });

  it('enforces the refund role matrix and reserves processing refunds', async () => {
    const customer = await createUser();
    const runner = await createUser('RUNNER');
    const admin = await createUser('ADMIN');
    const superAdmin = await createUser('SUPER_ADMIN');
    const { order, quote } = await readyOrder(customer);
    await createPayment(customer, order.id).expect(201);
    await simulate(customer, order.id, 'SUCCESS').expect(201);
    await request(server).get(`/v1/admin/orders/${order.id}/refunds`).set(auth(admin)).expect(200);
    await request(server)
      .get(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(superAdmin))
      .expect(200);
    await request(server)
      .get(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(customer))
      .expect(403);
    await request(server).get(`/v1/admin/orders/${order.id}/refunds`).set(auth(runner)).expect(403);

    const reservedAmount = Number((quote.amountDue - 1).toFixed(2));
    const processing = await request(server)
      .post(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(admin))
      .set('Idempotency-Key', `processing-${randomUUID()}`)
      .send({ amount: reservedAmount, reason: 'Provider processing reservation' })
      .expect(201);
    expect(body<RefundBody>(processing).status).toBe('PROCESSING');
    await request(server)
      .post(`/v1/admin/orders/${order.id}/refunds`)
      .set(auth(admin))
      .set('Idempotency-Key', `reserved-${randomUUID()}`)
      .send({ amount: 1.01, reason: 'Would exceed reserved amount' })
      .expect(409);

    const refund = await prisma.refund.findUniqueOrThrow({
      where: { id: body<RefundBody>(processing).id },
    });
    const intent = await prisma.paymentIntent.findFirstOrThrow({ where: { orderId: order.id } });
    const eventId = randomUUID();
    const event = fakeProvider.refundEvent(
      intent.providerIntentReference!,
      refund.id,
      refund.providerRefundReference!,
      'SUCCEEDED',
      eventId,
    );
    await Promise.all([
      payments.processProviderEvent(await fakeProvider.parseAndVerifyEvent(event)),
      payments.processProviderEvent(await fakeProvider.parseAndVerifyEvent(event)),
    ]);
    await expect(
      prisma.ledgerJournal.count({
        where: { sourceType: 'Refund', sourceReference: refund.id },
      }),
    ).resolves.toBe(1);
    await expect(
      prisma.paymentProviderEvent.count({
        where: { provider: 'FAKE', providerEventId: eventId, processingStatus: 'PROCESSED' },
      }),
    ).resolves.toBe(1);
  });

  it('prevents simultaneous refunds from exceeding the captured amount', async () => {
    const customer = await createUser();
    const finance = await createUser('FINANCE');
    const { order, quote } = await readyOrder(customer);
    await createPayment(customer, order.id).expect(201);
    await simulate(customer, order.id, 'SUCCESS').expect(201);
    const competingAmount = Number((quote.amountDue * 0.75).toFixed(2));
    const results = await Promise.all([
      request(server)
        .post(`/v1/admin/orders/${order.id}/refunds`)
        .set(auth(finance))
        .set('Idempotency-Key', `concurrent-a-${randomUUID()}`)
        .send({ amount: competingAmount, reason: 'Concurrent refund A' }),
      request(server)
        .post(`/v1/admin/orders/${order.id}/refunds`)
        .set(auth(finance))
        .set('Idempotency-Key', `concurrent-b-${randomUUID()}`)
        .send({ amount: competingAmount, reason: 'Concurrent refund B' }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    const succeeded = await prisma.refund.aggregate({
      where: { orderId: order.id, status: 'SUCCEEDED' },
      _sum: { amount: true },
    });
    expect(succeeded._sum.amount?.lessThanOrEqualTo(quote.amountDue)).toBe(true);
  });

  it('does not define revenue, runner payable, or settlement accounts', async () => {
    const forbidden = await prisma.ledgerAccount.count({
      where: { code: { in: ['PLATFORM_REVENUE', 'RUNNER_PAYABLE', 'SETTLEMENT'] } },
    });
    expect(forbidden).toBe(0);
  });
});
