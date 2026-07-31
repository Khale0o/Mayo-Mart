import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { FirebaseTokenVerifier } from '../src/auth/firebase-token-verifier.service';
import { TOKEN_VERIFIER, type TokenIdentity, type TokenVerifier } from '../src/auth/token-verifier';
import { PrismaService } from '../src/database/prisma.service';

class FakeTokenVerifier implements TokenVerifier {
  public identities = new Map<string, TokenIdentity>();
  public verify(token: string): Promise<TokenIdentity> {
    const identity = this.identities.get(token);
    return identity ? Promise.resolve(identity) : Promise.reject(new Error('invalid token'));
  }
}

interface TestUser {
  id: string;
  token: string;
}
interface Entity {
  id: string;
}
interface OrderBody extends Entity {
  status: string;
  paymentStatus: string;
  quotedTotal: number | null;
  deliveryAddress: { formattedAddress: string; latitude: number; longitude: number };
  stops: Array<{ sequence: number; items: Entity[] }>;
}
interface QuoteBody {
  metricSource: string;
  distanceMeters: number;
  baseFee: number;
  distanceFee: number;
  stopsFee: number;
  shoppingFee: number;
  minimumAdjustment: number;
  total: number;
  serviceSubtotal: number;
  estimatedPurchaseReserve: number;
  amountDue: number;
  expired: boolean;
}

describe('Phase 2 order and pricing core', () => {
  const verifier = new FakeTokenVerifier();
  const userIds: string[] = [];
  const zoneId = randomUUID();
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let sequence = 0;

  const auth = (token: string): { Authorization: string } => ({ Authorization: `Bearer ${token}` });
  const body = <T>(response: request.Response): T => response.body as T;
  const createUser = async (
    role: 'CUSTOMER' | 'RUNNER' | 'ADMIN' | 'SUPER_ADMIN' = 'CUSTOMER',
  ): Promise<TestUser> => {
    sequence += 1;
    const token = `phase2-token-${sequence}`;
    const identity: Required<TokenIdentity> = {
      provider: 'FIREBASE',
      subject: `phase2-subject-${sequence}`,
      phoneNumber: `+1777000${sequence.toString().padStart(4, '0')}`,
    };
    const user = await prisma.user.create({
      data: {
        phone: identity.phoneNumber,
        authProvider: identity.provider,
        authSubject: identity.subject,
        role,
        customerProfile:
          role === 'CUSTOMER' || role === 'RUNNER'
            ? { create: { fullName: 'Phase 2 Customer' } }
            : undefined,
        runnerProfile:
          role === 'RUNNER'
            ? { create: { fullName: 'Approved Runner', approvalStatus: 'APPROVED' } }
            : undefined,
      },
    });
    userIds.push(user.id);
    verifier.identities.set(token, identity);
    return { id: user.id, token };
  };
  const draft = (stopCount = 1): object => ({
    deliveryFormattedAddress: 'Delivery',
    deliveryLatitude: 31.2,
    deliveryLongitude: 31.2,
    stops: Array.from({ length: stopCount }, (_, index) => ({
      sequence: index + 1,
      taskType: index === 0 ? 'PURCHASE' : 'PICKUP',
      title: `Stop ${index + 1}`,
      formattedAddress: `Covered stop ${index + 1}`,
      latitude: 31 + index * 0.05,
      longitude: 31 + index * 0.05,
      items: index === 0 ? [{ name: 'Milk', quantity: 2, estimatedAmount: 20 }] : [],
    })),
  });
  const createOrder = (user: TestUser, stopCount = 1): request.Test =>
    request(server).post('/v1/customer/orders').set(auth(user.token)).send(draft(stopCount));
  const createRule = (
    admin: TestUser,
    name: string,
    from: Date,
    to?: Date,
    currency = 'EGP',
  ): request.Test =>
    request(server)
      .post('/v1/admin/pricing-rules')
      .set(auth(admin.token))
      .send({
        name,
        version: 1,
        currency,
        baseFee: 10,
        includedDistanceMeters: 500,
        perKilometerFee: 2,
        additionalStopFee: 3,
        shoppingServiceFee: 4,
        freeWaitingMinutes: 5,
        perWaitingMinuteFee: 1,
        routeDistanceMultiplier: 1.2,
        minimumCustomerTotal: 15,
        effectiveFrom: from.toISOString(),
        ...(to ? { effectiveTo: to.toISOString() } : {}),
      });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue(verifier)
      .overrideProvider(FirebaseTokenVerifier)
      .useValue({})
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalPipes(
      new ValidationPipe({ forbidNonWhitelisted: true, transform: true, whitelist: true }),
    );
    await app.init();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    await prisma.$executeRaw`
      INSERT INTO "service_zones" ("id", "name", "status", "boundary", "updated_at")
      VALUES (${zoneId}::uuid, ${`Phase 2 Zone ${zoneId}`}, 'ACTIVE',
        ST_Multi(ST_GeomFromText('POLYGON((30 30, 32 30, 32 32, 30 32, 30 30))', 4326)),
        CURRENT_TIMESTAMP)
    `;
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe('ALTER TABLE "order_quotes" DISABLE TRIGGER USER');
    await prisma.$executeRawUnsafe('ALTER TABLE "order_status_history" DISABLE TRIGGER USER');
    await prisma.$executeRawUnsafe('ALTER TABLE "audit_logs" DISABLE TRIGGER USER');
    await prisma.orderQuote.deleteMany({ where: { order: { customerUserId: { in: userIds } } } });
    await prisma.orderStatusHistory.deleteMany({
      where: { order: { customerUserId: { in: userIds } } },
    });
    await prisma.order.deleteMany({ where: { customerUserId: { in: userIds } } });
    await prisma.pricingRule.deleteMany({ where: { createdByUserId: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: userIds } } });
    await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.runnerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$executeRaw`DELETE FROM "service_zones" WHERE "id" = ${zoneId}::uuid`;
    await prisma.$executeRawUnsafe('ALTER TABLE "order_quotes" ENABLE TRIGGER USER');
    await prisma.$executeRawUnsafe('ALTER TABLE "order_status_history" ENABLE TRIGGER USER');
    await prisma.$executeRawUnsafe('ALTER TABLE "audit_logs" ENABLE TRIGGER USER');
    await app.close();
  });

  it('allows customers and approved runners, but denies admins, and enforces stop limits', async () => {
    const customer = await createUser();
    const runner = await createUser('RUNNER');
    const admin = await createUser('ADMIN');
    await createOrder(customer, 1).expect(201);
    const three = await createOrder(runner, 3).expect(201);
    expect(body<OrderBody>(three).stops).toHaveLength(3);
    const spatial = await prisma.$queryRaw<Array<{ order_srid: number; stop_srid: number }>>`
      SELECT ST_SRID(o."delivery_location")::integer AS order_srid,
             ST_SRID(s."location")::integer AS stop_srid
      FROM "orders" o JOIN "order_stops" s ON s."order_id" = o."id"
      WHERE o."id" = ${body<OrderBody>(three).id}::uuid LIMIT 1
    `;
    expect(spatial).toEqual([{ order_srid: 4326, stop_srid: 4326 }]);
    const indexes = await prisma.$queryRaw<Array<{ indexname: string; indexdef: string }>>`
      SELECT indexname, indexdef FROM pg_indexes
      WHERE indexname IN ('orders_delivery_location_gist_idx', 'order_stops_location_gist_idx')
      ORDER BY indexname
    `;
    expect(indexes).toHaveLength(2);
    expect(indexes.every((index) => index.indexdef.toLowerCase().includes('using gist'))).toBe(
      true,
    );
    await createOrder(admin).expect(403);
    await createOrder(customer, 0).expect(400);
    await createOrder(customer, 4).expect(400);
    await request(server)
      .post('/v1/customer/orders')
      .set(auth(customer.token))
      .send({
        ...draft(),
        status: 'PAID',
        paymentStatus: 'PAID',
        customerUserId: admin.id,
      })
      .expect(400);
  });

  it('snapshots saved addresses, enforces coverage, ownership, draft edits, and cancellation history', async () => {
    const owner = await createUser();
    const other = await createUser();
    const profile = await prisma.customerProfile.findUniqueOrThrow({ where: { userId: owner.id } });
    const address = await prisma.address.create({
      data: {
        customerId: profile.id,
        label: 'Home',
        formattedAddress: 'Original',
        latitude: 31.1,
        longitude: 31.1,
      },
    });
    const created = await request(server)
      .post('/v1/customer/orders')
      .set(auth(owner.token))
      .send({
        ...draft(),
        deliveryAddressId: address.id,
        deliveryFormattedAddress: undefined,
        deliveryLatitude: undefined,
        deliveryLongitude: undefined,
      })
      .expect(201);
    const order = body<OrderBody>(created);
    await prisma.address.update({
      where: { id: address.id },
      data: { formattedAddress: 'Changed' },
    });
    const retrieved = await request(server)
      .get(`/v1/customer/orders/${order.id}`)
      .set(auth(owner.token))
      .expect(200);
    expect(body<OrderBody>(retrieved).deliveryAddress.formattedAddress).toBe('Original');
    await request(server).get(`/v1/customer/orders/${order.id}`).set(auth(other.token)).expect(404);
    await request(server)
      .patch(`/v1/customer/orders/${order.id}`)
      .set(auth(owner.token))
      .send(draft(3))
      .expect(200);
    await request(server)
      .patch(`/v1/customer/orders/${order.id}`)
      .set(auth(owner.token))
      .send({
        ...draft(),
        stops: [{ ...body<{ stops: object[] }>(created).stops?.[0], latitude: 40 }],
      })
      .expect(400);
    const cancelled = await request(server)
      .post(`/v1/customer/orders/${order.id}/cancel`)
      .set(auth(owner.token))
      .send({ reason: 'No longer needed' })
      .expect(201);
    expect(body<OrderBody>(cancelled).status).toBe('CANCELLED');
    await request(server)
      .patch(`/v1/customer/orders/${order.id}`)
      .set(auth(owner.token))
      .send(draft())
      .expect(409);
    await request(server)
      .post('/v1/customer/orders')
      .set(auth(owner.token))
      .send({ ...draft(), deliveryLatitude: 40, deliveryLongitude: 40 })
      .expect(400);
  });

  it('administers non-overlapping versioned pricing with audit logs', async () => {
    const admin = await createUser('ADMIN');
    const customer = await createUser();
    await createRule(customer, 'Forbidden', new Date(), undefined, 'TST').expect(403);
    const first = await createRule(
      admin,
      'Standard',
      new Date(Date.now() - 60_000),
      undefined,
      'TST',
    ).expect(201);
    const firstId = body<Entity>(first).id;
    await request(server)
      .post(`/v1/admin/pricing-rules/${firstId}/activate`)
      .set(auth(admin.token))
      .send({})
      .expect(201);
    await request(server)
      .patch(`/v1/admin/pricing-rules/${firstId}`)
      .set(auth(admin.token))
      .send({ baseFee: 99 })
      .expect(409);
    const overlap = await createRule(
      admin,
      'Overlap',
      new Date(Date.now() - 30_000),
      undefined,
      'TST',
    ).expect(201);
    await request(server)
      .post(`/v1/admin/pricing-rules/${body<Entity>(overlap).id}/activate`)
      .set(auth(admin.token))
      .send({})
      .expect(409);
    await expect(
      prisma.auditLog.count({
        where: { actorUserId: admin.id, action: 'PRICING_RULE_ACTIVATED', entityId: firstId },
      }),
    ).resolves.toBe(1);
  });

  it('creates a server-owned PostGIS quote and confirms it without payment', async () => {
    const admin = await createUser('SUPER_ADMIN');
    const customer = await createUser();
    const existing = await prisma.pricingRule.findFirst({
      where: { currency: 'EGP', status: 'ACTIVE' },
    });
    if (!existing) {
      const rule = await createRule(admin, 'Quote Rule', new Date(Date.now() - 60_000)).expect(201);
      await request(server)
        .post(`/v1/admin/pricing-rules/${body<Entity>(rule).id}/activate`)
        .set(auth(admin.token))
        .send({})
        .expect(201);
    }
    const created = await createOrder(customer, 3).expect(201);
    const createdOrder = body<OrderBody>(created);
    const orderId = createdOrder.id;
    expect(createdOrder.paymentStatus).toBe('NOT_REQUIRED');
    await request(server)
      .post(`/v1/customer/orders/${orderId}/quote`)
      .set(auth(customer.token))
      .send({ distanceMeters: 1, total: 1 })
      .expect(400);
    const quoted = await request(server)
      .post(`/v1/customer/orders/${orderId}/quote`)
      .set(auth(customer.token))
      .send({})
      .expect(201);
    const quote = body<QuoteBody>(quoted);
    expect(quote.metricSource).toBe('POSTGIS_ESTIMATE');
    expect(quote.distanceMeters).toBeGreaterThan(0);
    expect(quote.total).toBeGreaterThanOrEqual(15);
    expect(quote.serviceSubtotal).toBe(quote.total);
    expect(quote.estimatedPurchaseReserve).toBe(20);
    expect(quote.amountDue).toBe(quote.serviceSubtotal + quote.estimatedPurchaseReserve);
    expect(quote.expired).toBe(false);
    const quotedOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(quotedOrder.paymentStatus).toBe('NOT_REQUIRED');
    const quoteRow = await prisma.orderQuote.findFirstOrThrow({ where: { orderId } });
    await expect(
      prisma.orderQuote.update({
        where: { id: quoteRow.id },
        data: { total: 1 },
      }),
    ).rejects.toThrow('order_quotes are immutable');
    const confirmed = await request(server)
      .post(`/v1/customer/orders/${orderId}/quote/confirm`)
      .set(auth(customer.token))
      .send({})
      .expect(201);
    expect(body<OrderBody>(confirmed)).toMatchObject({
      status: 'AWAITING_PAYMENT',
      paymentStatus: 'PENDING',
      quotedTotal: quote.amountDue,
    });
    await request(server)
      .post(`/v1/customer/orders/${orderId}/quote/confirm`)
      .set(auth(customer.token))
      .send({})
      .expect(409);
    await expect(
      prisma.orderStatusHistory.updateMany({
        where: { orderId },
        data: { reason: 'mutated' },
      }),
    ).rejects.toThrow('order_status_history is immutable');

    const concurrentOrder = body<OrderBody>(await createOrder(customer).expect(201)).id;
    const concurrent = await Promise.all([
      request(server)
        .post(`/v1/customer/orders/${concurrentOrder}/quote`)
        .set(auth(customer.token))
        .send({}),
      request(server)
        .post(`/v1/customer/orders/${concurrentOrder}/quote`)
        .set(auth(customer.token))
        .send({}),
    ]);
    expect(concurrent.map((response) => response.status).sort()).toEqual([201, 409]);
    await expect(prisma.orderQuote.count({ where: { orderId: concurrentOrder } })).resolves.toBe(1);
    const confirmations = await Promise.all([
      request(server)
        .post(`/v1/customer/orders/${concurrentOrder}/quote/confirm`)
        .set(auth(customer.token))
        .send({}),
      request(server)
        .post(`/v1/customer/orders/${concurrentOrder}/quote/confirm`)
        .set(auth(customer.token))
        .send({}),
    ]);
    expect(confirmations.map((response) => response.status).sort()).toEqual([201, 409]);
    await expect(
      prisma.orderStatusHistory.count({
        where: {
          orderId: concurrentOrder,
          previousStatus: 'QUOTED',
          newStatus: 'AWAITING_PAYMENT',
        },
      }),
    ).resolves.toBe(1);
    const other = await createUser();
    await request(server)
      .get(`/v1/customer/orders/${concurrentOrder}/quote`)
      .set(auth(other.token))
      .expect(404);
  });

  it('reports and blocks expired quotes and supports cursor/status list filtering', async () => {
    const customer = await createUser();
    const order = await createOrder(customer).expect(201);
    const orderId = body<OrderBody>(order).id;
    const active = await prisma.pricingRule.findFirstOrThrow({
      where: { status: 'ACTIVE', currency: 'EGP' },
    });
    const quote = await prisma.orderQuote.create({
      data: {
        orderId,
        pricingRuleId: active.id,
        pricingVersion: active.version,
        currency: 'EGP',
        metricSource: 'POSTGIS_ESTIMATE',
        distanceMeters: 1,
        baseFee: 1,
        distanceFee: 0,
        stopsFee: 0,
        shoppingFee: 0,
        waitingFee: 0,
        minimumAdjustment: 0,
        total: 1,
        serviceSubtotal: 1,
        estimatedPurchaseReserve: 0,
        amountDue: 1,
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await prisma.order.update({
      where: { id: orderId },
      data: { status: 'QUOTED', quotedTotal: 1 },
    });
    const current = await request(server)
      .get(`/v1/customer/orders/${orderId}/quote`)
      .set(auth(customer.token))
      .expect(200);
    expect(body<QuoteBody>(current).expired).toBe(true);
    await request(server)
      .post(`/v1/customer/orders/${orderId}/quote/confirm`)
      .set(auth(customer.token))
      .send({})
      .expect(409);
    const expiredOrder = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(expiredOrder.status).toBe('EXPIRED');
    await expect(
      prisma.orderStatusHistory.count({
        where: { orderId, previousStatus: 'QUOTED', newStatus: 'EXPIRED' },
      }),
    ).resolves.toBe(1);
    const list = await request(server)
      .get('/v1/customer/orders?status=EXPIRED')
      .set(auth(customer.token))
      .expect(200);
    expect(body<{ data: Entity[] }>(list).data.map((item) => item.id)).toContain(orderId);
    expect(quote.id).toBeDefined();
  });
});
