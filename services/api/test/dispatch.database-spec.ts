import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { createClient } from 'redis';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { FirebaseTokenVerifier } from '../src/auth/firebase-token-verifier.service';
import { TOKEN_VERIFIER, type TokenIdentity, type TokenVerifier } from '../src/auth/token-verifier';
import { PrismaService } from '../src/database/prisma.service';
import type { DispatchRun, Order } from '../src/generated/prisma/client';
import { DispatchCandidateProvider } from '../src/dispatch/dispatch-candidate.provider';
import { RunnerPresenceService } from '../src/dispatch/runner-presence.service';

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
  runnerId?: string;
}

describe('Phase 3B dispatch API and presence', () => {
  const verifier = new FakeTokenVerifier();
  const ids: string[] = [];
  const orderIds: string[] = [];
  const zoneId = randomUUID();
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let sequence = 0;

  const auth = (user: TestUser): { Authorization: string } => ({
    Authorization: `Bearer ${user.token}`,
  });
  const createUser = async (
    role: 'CUSTOMER' | 'RUNNER' | 'DISPATCHER' | 'ADMIN' | 'SUPER_ADMIN' | 'SUPPORT' | 'FINANCE',
    approved = true,
  ): Promise<TestUser> => {
    sequence += 1;
    const identity: Required<TokenIdentity> = {
      provider: 'FIREBASE',
      subject: `phase3b-${sequence}`,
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
            ? { create: { fullName: `Phase 3B ${role}` } }
            : undefined,
        runnerProfile:
          role === 'RUNNER'
            ? {
                create: {
                  fullName: 'Dispatch Runner',
                  approvalStatus: approved ? 'APPROVED' : 'PENDING',
                },
              }
            : undefined,
      },
      include: { runnerProfile: true },
    });
    const token = `phase3b-token-${sequence}`;
    verifier.identities.set(token, identity);
    ids.push(user.id);
    return { id: user.id, token, runnerId: user.runnerProfile?.id };
  };

  const activateVehicle = async (runner: TestUser): Promise<void> => {
    await prisma.vehicle.create({
      data: {
        runnerId: runner.runnerId!,
        type: 'MOTORCYCLE',
        plateNumber: `P3B-${randomUUID().slice(0, 8).toUpperCase()}`,
        status: 'ACTIVE',
      },
    });
  };

  const location = (
    latitude = 31,
    longitude = 31,
  ): {
    latitude: number;
    longitude: number;
    accuracy: number;
    locationTimestamp: string;
  } => ({
    latitude,
    longitude,
    accuracy: 5,
    locationTimestamp: new Date().toISOString(),
  });

  const createSearchingOrder = async (
    customer: TestUser,
  ): Promise<{ order: Order; run: DispatchRun }> => {
    const profile = await prisma.customerProfile.findUniqueOrThrow({
      where: { userId: customer.id },
    });
    const order = await prisma.order.create({
      data: {
        customerUserId: customer.id,
        customerId: profile.id,
        deliveryFormattedAddress: 'Private delivery snapshot',
        deliveryLatitude: 31.2,
        deliveryLongitude: 31.2,
        currency: 'EGP',
        status: 'SEARCHING_FOR_RUNNER',
        paymentStatus: 'PAID',
        stops: {
          create: {
            sequence: 1,
            taskType: 'DOCUMENT',
            title: 'Document pickup',
            formattedAddress: 'Private pickup snapshot',
            latitude: 31,
            longitude: 31,
          },
        },
      },
    });
    const run = await prisma.dispatchRun.create({
      data: { orderId: order.id, status: 'SEARCHING', startedAt: new Date() },
    });
    orderIds.push(order.id);
    return { order, run };
  };

  beforeAll(async () => {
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
            PAYMENT_FAKE_SIMULATOR_ENABLED: false,
            LOG_LEVEL: 'silent',
            RUNNER_PRESENCE_TTL_SECONDS: 90,
            RUNNER_LOCATION_MAX_AGE_SECONDS: 120,
            RUNNER_LOCATION_FUTURE_SKEW_SECONDS: 30,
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
      new ValidationPipe({ forbidNonWhitelisted: true, transform: true, whitelist: true }),
    );
    await app.init();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    await prisma.$executeRaw`
      INSERT INTO service_zones (id, name, status, boundary, updated_at)
      VALUES (
        ${zoneId}::uuid, ${`Phase 3B ${zoneId}`}, 'ACTIVE',
        ST_Multi(ST_GeomFromText('POLYGON((30 30,32 30,32 32,30 32,30 30))', 4326)),
        NOW()
      )
    `;
  });

  afterAll(async () => {
    const redis = createClient({ url: process.env.REDIS_URL ?? 'redis://localhost:6379' });
    await redis.connect();
    for (const key of await redis.keys('runner:presence:*')) await redis.del(key);
    await redis.quit();
    const queue = new Queue('city-runner-dispatch', {
      connection: { host: 'localhost', port: 6379 },
    });
    await queue.obliterate({ force: true });
    await queue.close();
    for (const table of ['order_status_history', 'audit_logs']) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER USER`);
    }
    await prisma.orderAssignment.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.dispatchOffer.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.dispatchRun.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.outboxEvent.deleteMany({ where: { aggregateId: { in: orderIds } } });
    await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
    await prisma.vehicle.deleteMany({ where: { runner: { userId: { in: ids } } } });
    await prisma.runnerProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.customerProfile.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$executeRaw`DELETE FROM service_zones WHERE id = ${zoneId}::uuid`;
    for (const table of ['order_status_history', 'audit_logs']) {
      await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER USER`);
    }
    await app.close();
  });

  it('enforces approval, vehicle, coverage, boundary, and timestamp rules', async () => {
    const pending = await createUser('RUNNER', false);
    await request(server)
      .post('/v1/runner/availability/online')
      .set(auth(pending))
      .send(location())
      .expect(403);
    const runner = await createUser('RUNNER');
    await request(server)
      .post('/v1/runner/availability/online')
      .set(auth(runner))
      .send(location())
      .expect(409);
    await activateVehicle(runner);
    await request(server)
      .post('/v1/runner/availability/online')
      .set(auth(runner))
      .send(location(31, 30))
      .expect(201);
    await request(server)
      .post('/v1/runner/availability/heartbeat')
      .set(auth(runner))
      .send(location(31.1, 31.1))
      .expect(201);
    await request(server)
      .post('/v1/runner/availability/heartbeat')
      .set(auth(runner))
      .send(location(40, 40))
      .expect(400);
    await request(server)
      .post('/v1/runner/availability/heartbeat')
      .set(auth(runner))
      .send({ ...location(), locationTimestamp: new Date(Date.now() - 300_000).toISOString() })
      .expect(400);
    await request(server)
      .post('/v1/runner/availability/offline')
      .set(auth(runner))
      .send({})
      .expect(201);
  });

  it('selects only fresh eligible candidates ordered by PostGIS estimate', async () => {
    const customer = await createUser('CUSTOMER');
    const near = await createUser('RUNNER');
    const far = await createUser('RUNNER');
    await activateVehicle(near);
    await activateVehicle(far);
    await request(server)
      .post('/v1/runner/availability/online')
      .set(auth(near))
      .send(location(31.001, 31.001))
      .expect(201);
    await request(server)
      .post('/v1/runner/availability/online')
      .set(auth(far))
      .send(location(31.01, 31.01))
      .expect(201);
    const { order, run } = await createSearchingOrder(customer);
    const candidates = await app.get(DispatchCandidateProvider).find(order.id, run.id, 5000, 3);
    expect(candidates.map((candidate) => candidate.runnerId)).toEqual([
      near.runnerId,
      far.runnerId,
    ]);
    expect(
      candidates.every((candidate) => candidate.metricSource === 'DISPATCH_POSTGIS_ESTIMATE'),
    ).toBe(true);
  });

  it('creates exactly one assignment under simultaneous offer acceptance', async () => {
    const customer = await createUser('CUSTOMER');
    const runnerA = await createUser('RUNNER');
    const runnerB = await createUser('RUNNER');
    await activateVehicle(runnerA);
    await activateVehicle(runnerB);
    for (const runner of [runnerA, runnerB]) {
      await request(server)
        .post('/v1/runner/availability/online')
        .set(auth(runner))
        .send(location())
        .expect(201);
    }
    const { order, run } = await createSearchingOrder(customer);
    const offerA = await prisma.dispatchOffer.create({
      data: {
        dispatchRunId: run.id,
        orderId: order.id,
        runnerId: runnerA.runnerId!,
        round: 1,
        distanceEstimateMeters: 100,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const offerB = await prisma.dispatchOffer.create({
      data: {
        dispatchRunId: run.id,
        orderId: order.id,
        runnerId: runnerB.runnerId!,
        round: 1,
        distanceEstimateMeters: 101,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await request(server).get(`/v1/runner/offers/${offerA.id}`).set(auth(runnerB)).expect(404);
    const results = await Promise.all([
      request(server).post(`/v1/runner/offers/${offerA.id}/accept`).set(auth(runnerA)).send({}),
      request(server).post(`/v1/runner/offers/${offerB.id}/accept`).set(auth(runnerB)).send({}),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    await expect(
      prisma.orderAssignment.count({ where: { orderId: order.id, status: 'ACTIVE' } }),
    ).resolves.toBe(1);
    await expect(
      prisma.dispatchOffer.count({ where: { orderId: order.id, status: 'ACCEPTED' } }),
    ).resolves.toBe(1);
    const assigned = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(assigned.status).toBe('ASSIGNED');
    await expect(
      prisma.orderStatusHistory.count({ where: { orderId: order.id, newStatus: 'ASSIGNED' } }),
    ).resolves.toBe(1);
    const winner = await prisma.orderAssignment.findFirstOrThrow({
      where: { orderId: order.id, status: 'ACTIVE' },
      include: { runner: true },
    });
    expect(winner.runner.availabilityStatus).toBe('BUSY');
    const loserOffer = await prisma.dispatchOffer.findFirstOrThrow({
      where: { orderId: order.id, status: 'CANCELLED' },
    });
    expect(loserOffer.id).toBe(offerA.id === winner.acceptedOfferId ? offerB.id : offerA.id);
  });

  it('protects stale presence, busy offline, and dispatch administration roles', async () => {
    const customer = await createUser('CUSTOMER');
    const runner = await createUser('RUNNER');
    const dispatcher = await createUser('DISPATCHER');
    const admin = await createUser('ADMIN');
    const superAdmin = await createUser('SUPER_ADMIN');
    const support = await createUser('SUPPORT');
    const finance = await createUser('FINANCE');
    await activateVehicle(runner);
    await request(server)
      .post('/v1/runner/availability/online')
      .set(auth(runner))
      .send(location())
      .expect(201);
    const { order, run } = await createSearchingOrder(customer);
    const offer = await prisma.dispatchOffer.create({
      data: {
        dispatchRunId: run.id,
        orderId: order.id,
        runnerId: runner.runnerId!,
        round: 1,
        distanceEstimateMeters: 10,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const redis = createClient({ url: process.env.REDIS_URL ?? 'redis://localhost:6379' });
    await redis.connect();
    await redis.del(`runner:presence:${runner.runnerId}`);
    await redis.quit();
    await request(server)
      .post(`/v1/runner/offers/${offer.id}/accept`)
      .set(auth(runner))
      .send({})
      .expect(409);
    await app.get(RunnerPresenceService).reconcileStale();
    const reconciled = await prisma.runnerProfile.findUniqueOrThrow({
      where: { id: runner.runnerId },
    });
    expect(reconciled.availabilityStatus).toBe('OFFLINE');
    for (const allowed of [dispatcher, admin, superAdmin]) {
      await request(server).get('/v1/admin/dispatch/orders').set(auth(allowed)).expect(200);
    }
    for (const denied of [customer, runner, support, finance]) {
      await request(server).get('/v1/admin/dispatch/orders').set(auth(denied)).expect(403);
    }
  });

  it('uses one atomic boundary for manual and automatic assignment races', async () => {
    const customer = await createUser('CUSTOMER');
    const runner = await createUser('RUNNER');
    const dispatcher = await createUser('DISPATCHER');
    await activateVehicle(runner);
    await request(server)
      .post('/v1/runner/availability/online')
      .set(auth(runner))
      .send(location())
      .expect(201);
    const { order, run } = await createSearchingOrder(customer);
    const offer = await prisma.dispatchOffer.create({
      data: {
        dispatchRunId: run.id,
        orderId: order.id,
        runnerId: runner.runnerId!,
        round: 1,
        distanceEstimateMeters: 25,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const results = await Promise.all([
      request(server).post(`/v1/runner/offers/${offer.id}/accept`).set(auth(runner)).send({}),
      request(server)
        .post(`/v1/admin/dispatch/orders/${order.id}/assign`)
        .set(auth(dispatcher))
        .send({ runnerId: runner.runnerId }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    await expect(
      prisma.orderAssignment.count({ where: { orderId: order.id, status: 'ACTIVE' } }),
    ).resolves.toBe(1);
    await request(server)
      .post('/v1/runner/availability/offline')
      .set(auth(runner))
      .send({})
      .expect(409);
    await expect(
      prisma.auditLog.count({
        where: {
          entityType: 'OrderAssignment',
          action: { in: ['order.assignment.automatic', 'order.assignment.manual'] },
          afterData: { path: ['orderId'], equals: order.id },
        },
      }),
    ).resolves.toBe(1);
  });

  it('keeps offer polling private and blocks rejected or expired offers', async () => {
    const customer = await createUser('CUSTOMER');
    const runner = await createUser('RUNNER');
    await activateVehicle(runner);
    await request(server)
      .post('/v1/runner/availability/online')
      .set(auth(runner))
      .send(location())
      .expect(201);
    const first = await createSearchingOrder(customer);
    const rejected = await prisma.dispatchOffer.create({
      data: {
        dispatchRunId: first.run.id,
        orderId: first.order.id,
        runnerId: runner.runnerId!,
        round: 1,
        distanceEstimateMeters: 40,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const list = await request(server).get('/v1/runner/offers').set(auth(runner)).expect(200);
    expect(JSON.stringify(list.body)).not.toMatch(/formattedAddress|phone|payment|ledger/i);
    await request(server)
      .post(`/v1/runner/offers/${rejected.id}/reject`)
      .set(auth(runner))
      .send({ reasonCode: 'NOT_AVAILABLE' })
      .expect(201);
    await request(server)
      .post(`/v1/runner/offers/${rejected.id}/accept`)
      .set(auth(runner))
      .send({})
      .expect(409);

    const second = await createSearchingOrder(customer);
    const expired = await prisma.dispatchOffer.create({
      data: {
        dispatchRunId: second.run.id,
        orderId: second.order.id,
        runnerId: runner.runnerId!,
        round: 1,
        distanceEstimateMeters: 50,
        offeredAt: new Date(Date.now() - 120_000),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    await request(server)
      .post(`/v1/runner/offers/${expired.id}/accept`)
      .set(auth(runner))
      .send({})
      .expect(409);
  });
});
