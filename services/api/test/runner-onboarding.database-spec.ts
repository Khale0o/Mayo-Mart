import { randomInt, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { FirebaseTokenVerifier } from '../src/auth/firebase-token-verifier.service';
import { TOKEN_VERIFIER, type TokenIdentity, type TokenVerifier } from '../src/auth/token-verifier';
import { PrismaService } from '../src/database/prisma.service';
import type { UserRole, UserStatus } from '../src/generated/prisma/enums';

class FakeTokenVerifier implements TokenVerifier {
  private readonly identities = new Map<string, TokenIdentity>();

  public add(token: string, identity: TokenIdentity): void {
    this.identities.set(token, identity);
  }

  public verify(token: string): Promise<TokenIdentity> {
    const identity = this.identities.get(token);
    return identity ? Promise.resolve(identity) : Promise.reject(new Error('invalid token'));
  }
}

interface TestUser {
  id: string;
  token: string;
}

interface ApplicationBody {
  id: string;
  userId: string;
  fullName: string;
  approvalStatus: string;
  availabilityStatus: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewReason: string | null;
  vehicle: {
    id: string;
    plateNumber: string;
    type: string;
    maximumWeightKg: number | null;
  };
}

describe('runner onboarding workflow', () => {
  const verifier = new FakeTokenVerifier();
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;

  const responseBody = <T>(response: request.Response): T => response.body as T;
  const auth = (user: TestUser): { Authorization: string } => ({
    Authorization: `Bearer ${user.token}`,
  });

  const createUser = async (
    role: UserRole = 'CUSTOMER',
    status: UserStatus = 'ACTIVE',
  ): Promise<TestUser> => {
    const suffix = randomUUID();
    const identity: Required<TokenIdentity> = {
      provider: 'FIREBASE',
      subject: `runner-subject-${suffix}`,
      phoneNumber: `+177${randomInt(10_000_000_000, 99_999_999_999)}`,
    };
    const user = await prisma.user.create({
      data: {
        phone: identity.phoneNumber,
        authProvider: identity.provider,
        authSubject: identity.subject,
        role,
        status,
      },
    });
    const token = `runner-token-${suffix}`;
    verifier.add(token, identity);
    return { id: user.id, token };
  };

  const applicationData = (
    plateNumber = `RUN-${randomUUID().slice(0, 8).toUpperCase()}`,
  ): Record<string, unknown> => ({
    fullName: '  Runner   Applicant  ',
    vehicleType: 'MOTORCYCLE',
    plateNumber,
    maximumWeightKg: 25.5,
  });

  const apply = (user: TestUser, data: Record<string, unknown> = applicationData()): request.Test =>
    request(server).post('/v1/runner/application').set(auth(user)).send(data);

  const adminPost = (
    admin: TestUser,
    runnerId: string,
    action: 'approve' | 'reject' | 'suspend',
    data: Record<string, unknown> = {},
  ): request.Test =>
    request(server)
      .post(`/v1/admin/runner-applications/${runnerId}/${action}`)
      .set(auth(admin))
      .send(data);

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
      new ValidationPipe({
        forbidNonWhitelisted: true,
        transform: true,
        whitelist: true,
      }),
    );
    await app.init();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('transactionally creates a normalized application, vehicle, and audit', async () => {
    const applicant = await createUser();
    const response = await apply(applicant).expect(201);
    const application = responseBody<ApplicationBody>(response);
    expect(application).toMatchObject({
      userId: applicant.id,
      fullName: 'Runner Applicant',
      approvalStatus: 'PENDING',
      availabilityStatus: 'OFFLINE',
      vehicle: { type: 'MOTORCYCLE', maximumWeightKg: 25.5 },
    });
    expect(application.vehicle.plateNumber).toMatch(/^RUN-/u);
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: applicant.id } }),
    ).resolves.toMatchObject({ role: 'CUSTOMER' });
    await expect(
      prisma.auditLog.count({
        where: {
          entityId: application.id,
          action: 'runner.application.created',
        },
      }),
    ).resolves.toBe(1);
  });

  it('rolls back profile and audit when the plate is already owned', async () => {
    const first = await createUser();
    const second = await createUser();
    const plate = `DUP-${randomUUID().slice(0, 8).toUpperCase()}`;
    await apply(first, applicationData(plate)).expect(201);
    await apply(second, applicationData(plate)).expect(409);
    await expect(prisma.runnerProfile.count({ where: { userId: second.id } })).resolves.toBe(0);
    await expect(prisma.auditLog.count({ where: { actorUserId: second.id } })).resolves.toBe(0);
  });

  it('rejects a duplicate application', async () => {
    const applicant = await createUser();
    await apply(applicant).expect(201);
    await apply(applicant).expect(409);
    await expect(prisma.runnerProfile.count({ where: { userId: applicant.id } })).resolves.toBe(1);
  });

  it('rejects protected application fields', async () => {
    const applicant = await createUser();
    await apply(applicant, {
      ...applicationData(),
      userId: applicant.id,
      role: 'RUNNER',
      approvalStatus: 'APPROVED',
      availabilityStatus: 'ONLINE',
      rating: 5,
    }).expect(400);
    await expect(prisma.runnerProfile.count({ where: { userId: applicant.id } })).resolves.toBe(0);
  });

  it('isolates applicant reads by authenticated ownership', async () => {
    const owner = await createUser();
    const other = await createUser();
    await apply(owner).expect(201);
    await request(server).get('/v1/runner/application').set(auth(other)).expect(404);
  });

  it('allows normalized edits while pending', async () => {
    const applicant = await createUser();
    await apply(applicant).expect(201);
    const response = await request(server)
      .patch('/v1/runner/application')
      .set(auth(applicant))
      .send({
        fullName: '  Corrected   Runner ',
        plateNumber: `ED-${randomUUID().slice(0, 8)}`,
      })
      .expect(200);
    const updated = responseBody<ApplicationBody>(response);
    expect(updated.fullName).toBe('Corrected Runner');
    expect(updated.vehicle.plateNumber).toMatch(/^ED-/u);
  });

  it('approval changes role, keeps OFFLINE, audits, and blocks editing', async () => {
    const applicant = await createUser();
    const admin = await createUser('ADMIN');
    const created = await apply(applicant).expect(201);
    const runnerId = responseBody<ApplicationBody>(created).id;
    const approved = await adminPost(admin, runnerId, 'approve').expect(201);
    expect(responseBody<ApplicationBody>(approved)).toMatchObject({
      approvalStatus: 'APPROVED',
      availabilityStatus: 'OFFLINE',
    });
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: applicant.id } }),
    ).resolves.toMatchObject({ role: 'RUNNER' });
    await request(server)
      .patch('/v1/runner/application')
      .set(auth(applicant))
      .send({ fullName: 'Forbidden Edit' })
      .expect(409);
    await expect(
      prisma.auditLog.count({
        where: { entityId: runnerId, action: 'runner.application.approved' },
      }),
    ).resolves.toBe(1);
  });

  it('allows rejected correction and concurrency-safe resubmission', async () => {
    const applicant = await createUser();
    const admin = await createUser('SUPER_ADMIN');
    const created = await apply(applicant).expect(201);
    const application = responseBody<ApplicationBody>(created);
    await adminPost(admin, application.id, 'reject', {
      reason: 'Plate photo details are inconsistent',
    }).expect(201);
    await request(server)
      .patch('/v1/runner/application')
      .set(auth(applicant))
      .send({ plateNumber: `FIX-${randomUUID().slice(0, 8)}` })
      .expect(200);
    const responses = await Promise.all([
      request(server).post('/v1/runner/application/resubmit').set(auth(applicant)).send({}),
      request(server).post('/v1/runner/application/resubmit').set(auth(applicant)).send({}),
    ]);
    expect(responses.map((item) => item.status).sort()).toEqual([201, 409]);
    const successful = responses.find((item) => item.status === 201);
    expect(responseBody<ApplicationBody>(successful as request.Response)).toMatchObject({
      approvalStatus: 'PENDING',
      reviewedAt: null,
      reviewReason: null,
    });
    await expect(
      prisma.auditLog.count({
        where: { entityId: application.id, action: 'runner.application.resubmitted' },
      }),
    ).resolves.toBe(1);
  });

  it('restricts admin list/detail and supports a validated status filter', async () => {
    const applicant = await createUser();
    const admin = await createUser('ADMIN');
    const created = await apply(applicant).expect(201);
    const runnerId = responseBody<ApplicationBody>(created).id;
    await request(server).get('/v1/admin/runner-applications').set(auth(applicant)).expect(403);
    const list = await request(server)
      .get('/v1/admin/runner-applications?status=PENDING')
      .set(auth(admin))
      .expect(200);
    expect(responseBody<ApplicationBody[]>(list).some((item) => item.id === runnerId)).toBe(true);
    await request(server)
      .get(`/v1/admin/runner-applications/${runnerId}`)
      .set(auth(admin))
      .expect(200);
    await request(server)
      .get('/v1/admin/runner-applications?status=INVALID')
      .set(auth(admin))
      .expect(400);
  });

  it('rejection keeps CUSTOMER and rejects repeated/conflicting decisions', async () => {
    const applicant = await createUser();
    const admin = await createUser('ADMIN');
    const created = await apply(applicant).expect(201);
    const runnerId = responseBody<ApplicationBody>(created).id;
    await adminPost(admin, runnerId, 'reject', {
      reason: 'Application information requires correction',
    }).expect(201);
    await adminPost(admin, runnerId, 'reject', {
      reason: 'Repeated rejection is not allowed',
    }).expect(409);
    await adminPost(admin, runnerId, 'approve').expect(409);
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: applicant.id } }),
    ).resolves.toMatchObject({ role: 'CUSTOMER' });
    await expect(
      prisma.auditLog.count({
        where: { entityId: runnerId, action: 'runner.application.rejected' },
      }),
    ).resolves.toBe(1);
  });

  it('suspension forces OFFLINE, audits, and retains the RUNNER role', async () => {
    const applicant = await createUser();
    const admin = await createUser('SUPER_ADMIN');
    const created = await apply(applicant).expect(201);
    const runnerId = responseBody<ApplicationBody>(created).id;
    await adminPost(admin, runnerId, 'approve').expect(201);
    const suspended = await adminPost(admin, runnerId, 'suspend', {
      reason: 'Operational compliance review required',
    }).expect(201);
    expect(responseBody<ApplicationBody>(suspended)).toMatchObject({
      approvalStatus: 'SUSPENDED',
      availabilityStatus: 'OFFLINE',
    });
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: applicant.id } }),
    ).resolves.toMatchObject({ role: 'RUNNER', status: 'ACTIVE' });
    await expect(
      prisma.auditLog.count({
        where: { entityId: runnerId, action: 'runner.application.suspended' },
      }),
    ).resolves.toBe(1);
  });

  it('allows only one simultaneous approval decision', async () => {
    const applicant = await createUser();
    const admin = await createUser('ADMIN');
    const created = await apply(applicant).expect(201);
    const runnerId = responseBody<ApplicationBody>(created).id;
    const responses = await Promise.all([
      adminPost(admin, runnerId, 'approve'),
      adminPost(admin, runnerId, 'approve'),
    ]);
    expect(responses.map((item) => item.status).sort()).toEqual([201, 409]);
    await expect(
      prisma.auditLog.count({
        where: { entityId: runnerId, action: 'runner.application.approved' },
      }),
    ).resolves.toBe(1);
  });

  it('keeps audit logs immutable', async () => {
    const applicant = await createUser();
    const created = await apply(applicant).expect(201);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: responseBody<ApplicationBody>(created).id },
    });
    await expect(
      prisma.auditLog.update({
        where: { id: audit.id },
        data: { action: 'tampered' },
      }),
    ).rejects.toBeDefined();
  });

  it.each(['SUSPENDED', 'DELETED'] as const)(
    'blocks %s applicant user accounts',
    async (status) => {
      const applicant = await createUser('CUSTOMER', status);
      await request(server).get('/v1/runner/application').set(auth(applicant)).expect(401);
    },
  );
});
