import { randomUUID } from 'node:crypto';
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

  public clear(): void {
    this.identities.clear();
  }

  public verify(token: string): Promise<TokenIdentity> {
    const identity = this.identities.get(token);
    return identity ? Promise.resolve(identity) : Promise.reject(new Error('invalid fake token'));
  }
}

interface TestUser {
  id: string;
  token: string;
  phone: string;
}

interface ProfileBody {
  id: string;
  fullName: string;
  rating: number;
}

interface AddressBody {
  id: string;
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
}

interface ErrorBody {
  message: string | string[];
}

describe('customer profile, addresses, and coverage', () => {
  const verifier = new FakeTokenVerifier();
  const userIds = new Set<string>();
  const zoneIds = new Set<string>();
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let sequence = 0;

  const body = <T>(response: request.Response): T => response.body as T;
  const authorization = (token: string): { Authorization: string } => ({
    Authorization: `Bearer ${token}`,
  });

  const createUser = async (
    role: UserRole = 'CUSTOMER',
    status: UserStatus = 'ACTIVE',
  ): Promise<TestUser> => {
    sequence += 1;
    const suffix = sequence.toString().padStart(7, '0');
    const identity: Required<TokenIdentity> = {
      provider: 'FIREBASE',
      subject: `phase1c-subject-${suffix}`,
      phoneNumber: `+1666${suffix}`,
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
    const token = `phase1c-token-${suffix}`;
    verifier.add(token, identity);
    userIds.add(user.id);
    return { id: user.id, token, phone: user.phone };
  };

  const putProfile = (user: TestUser, fullName = 'Test Customer'): request.Test =>
    request(server).put('/v1/customer/profile').set(authorization(user.token)).send({ fullName });

  const approveAsRunner = async (user: TestUser): Promise<void> => {
    await prisma.$transaction([
      prisma.runnerProfile.create({
        data: {
          userId: user.id,
          fullName: 'Approved Runner',
          approvalStatus: 'APPROVED',
          availabilityStatus: 'OFFLINE',
        },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { role: 'RUNNER' },
      }),
    ]);
  };

  const createZone = async (status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE'): Promise<void> => {
    const id = randomUUID();
    zoneIds.add(id);
    await prisma.$executeRaw`
      INSERT INTO "service_zones" ("id", "name", "status", "boundary", "updated_at")
      VALUES (
        ${id}::uuid,
        ${`Phase 1C Zone ${id}`},
        ${status}::service_zone_status,
        ST_Multi(ST_GeomFromText(
          'POLYGON((30 30, 32 30, 32 32, 30 32, 30 30))',
          4326
        )),
        CURRENT_TIMESTAMP
      )
    `;
  };

  const postAddress = (
    user: TestUser,
    overrides: Partial<Omit<AddressBody, 'id'>> = {},
  ): request.Test =>
    request(server)
      .post('/v1/customer/addresses')
      .set(authorization(user.token))
      .send({
        label: 'Home',
        formattedAddress: 'Inside coverage',
        latitude: 31,
        longitude: 31,
        ...overrides,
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

  afterEach(async () => {
    verifier.clear();
    const ids = [...userIds];
    if (ids.length > 0) {
      await prisma.address.deleteMany({
        where: { customer: { userId: { in: ids } } },
      });
      await prisma.runnerProfile.deleteMany({ where: { userId: { in: ids } } });
      await prisma.customerProfile.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
      userIds.clear();
    }
    for (const id of zoneIds) {
      await prisma.$executeRaw`DELETE FROM "service_zones" WHERE "id" = ${id}::uuid`;
    }
    zoneIds.clear();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns a controlled not-created result before profile creation', async () => {
    const user = await createUser();
    const response = await request(server)
      .get('/v1/customer/profile')
      .set(authorization(user.token))
      .expect(404);
    expect(body<ErrorBody>(response).message).toBe('Customer profile has not been created');
  });

  it('creates and normalizes a safe customer profile', async () => {
    const user = await createUser();
    const response = await putProfile(user, '  Mona   Ahmed  ').expect(200);
    expect(body<ProfileBody>(response)).toMatchObject({
      fullName: 'Mona Ahmed',
      rating: 0,
    });
    expect(response.body).not.toHaveProperty('userId');
  });

  it('updates and repeatedly upserts one profile', async () => {
    const user = await createUser();
    const first = await putProfile(user, 'First Name').expect(200);
    const second = await putProfile(user, 'Updated Name').expect(200);
    expect(body<ProfileBody>(second).id).toBe(body<ProfileBody>(first).id);
    expect(body<ProfileBody>(second).fullName).toBe('Updated Name');
    await expect(prisma.customerProfile.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it('handles concurrent profile creation without duplicates', async () => {
    const user = await createUser();
    const responses = await Promise.all(
      Array.from({ length: 6 }, () => putProfile(user, 'Concurrent Customer')),
    );
    expect(responses.every((response) => response.status === 200)).toBe(true);
    await expect(prisma.customerProfile.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it('rejects protected profile fields', async () => {
    const user = await createUser();
    await request(server)
      .put('/v1/customer/profile')
      .set(authorization(user.token))
      .send({ fullName: 'Safe Name', rating: 5, role: 'SUPER_ADMIN', userId: user.id })
      .expect(400);
    await expect(prisma.customerProfile.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it('requires a profile before address creation', async () => {
    const user = await createUser();
    await createZone();
    await postAddress(user).expect(400);
  });

  it('rejects customer ownership fields in an address body', async () => {
    const user = await createUser();
    await putProfile(user).expect(200);
    await createZone();
    await request(server)
      .post('/v1/customer/addresses')
      .set(authorization(user.token))
      .send({
        label: 'Home',
        formattedAddress: 'Inside coverage',
        latitude: 31,
        longitude: 31,
        customerId: randomUUID(),
      })
      .expect(400);
    await expect(prisma.address.count()).resolves.toBe(0);
  });

  it('creates an address inside active coverage with database-managed geometry', async () => {
    const user = await createUser();
    await putProfile(user).expect(200);
    await createZone();
    const response = await postAddress(user).expect(201);
    const address = body<AddressBody>(response);
    expect(address).toMatchObject({ latitude: 31, longitude: 31 });
    expect(response.body).not.toHaveProperty('customerId');
    const geometry = await prisma.$queryRaw<Array<{ point: string }>>`
      SELECT ST_AsText("location") AS point
      FROM "addresses"
      WHERE "id" = ${address.id}::uuid
    `;
    expect(geometry).toEqual([{ point: 'POINT(31 31)' }]);
  });

  it('rejects an address outside active service zones', async () => {
    const user = await createUser();
    await putProfile(user).expect(200);
    await createZone();
    const response = await postAddress(user, {
      latitude: 40,
      longitude: 40,
    }).expect(400);
    expect(body<ErrorBody>(response).message).toBe('Address is outside the active service area');
  });

  it('accepts a point on the active-zone boundary through ST_Covers', async () => {
    const user = await createUser();
    await putProfile(user).expect(200);
    await createZone();
    await postAddress(user, { latitude: 30, longitude: 30 }).expect(201);
  });

  it('lists only the current customer addresses', async () => {
    const first = await createUser();
    const second = await createUser();
    await putProfile(first).expect(200);
    await putProfile(second).expect(200);
    await createZone();
    const firstAddress = await postAddress(first, { label: 'First' }).expect(201);
    await postAddress(second, { label: 'Second' }).expect(201);
    const response = await request(server)
      .get('/v1/customer/addresses')
      .set(authorization(first.token))
      .expect(200);
    expect(body<AddressBody[]>(response).map((item) => item.id)).toEqual([
      body<AddressBody>(firstAddress).id,
    ]);
  });

  it('updates an owned address and rechecks coverage', async () => {
    const user = await createUser();
    await putProfile(user).expect(200);
    await createZone();
    const created = await postAddress(user).expect(201);
    const response = await request(server)
      .patch(`/v1/customer/addresses/${body<AddressBody>(created).id}`)
      .set(authorization(user.token))
      .send({ label: '  Work  ', latitude: 31.5 })
      .expect(200);
    expect(body<AddressBody>(response)).toMatchObject({
      label: 'Work',
      latitude: 31.5,
      longitude: 31,
    });
  });

  it('deletes only the address and preserves the profile', async () => {
    const user = await createUser();
    await putProfile(user).expect(200);
    await createZone();
    const created = await postAddress(user).expect(201);
    await request(server)
      .delete(`/v1/customer/addresses/${body<AddressBody>(created).id}`)
      .set(authorization(user.token))
      .expect(204);
    await expect(prisma.customerProfile.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it('hides another customer address from list, update, and delete', async () => {
    const owner = await createUser();
    const other = await createUser();
    await putProfile(owner).expect(200);
    await putProfile(other).expect(200);
    await createZone();
    const created = await postAddress(owner).expect(201);
    const id = body<AddressBody>(created).id;
    const list = await request(server)
      .get('/v1/customer/addresses')
      .set(authorization(other.token))
      .expect(200);
    expect(body<AddressBody[]>(list)).toEqual([]);
    await request(server)
      .patch(`/v1/customer/addresses/${id}`)
      .set(authorization(other.token))
      .send({ label: 'Stolen' })
      .expect(404);
    await request(server)
      .delete(`/v1/customer/addresses/${id}`)
      .set(authorization(other.token))
      .expect(404);
  });

  it.each([
    { latitude: 91, longitude: 31 },
    { latitude: -91, longitude: 31 },
    { latitude: 31, longitude: 181 },
    { latitude: 31, longitude: -181 },
  ])('rejects invalid coordinates %#', async (coordinates) => {
    const user = await createUser();
    await putProfile(user).expect(200);
    await createZone();
    await postAddress(user, coordinates).expect(400);
  });

  it.each(['SUSPENDED', 'DELETED'] as const)('continues to block %s customers', async (status) => {
    const user = await createUser('CUSTOMER', status);
    await request(server).get('/v1/customer/profile').set(authorization(user.token)).expect(401);
  });

  it('returns 403 for a non-customer database role', async () => {
    const user = await createUser('SUPPORT');
    await request(server).get('/v1/customer/profile').set(authorization(user.token)).expect(403);
  });

  it('allows an approved RUNNER to read and update an existing customer profile', async () => {
    const user = await createUser();
    await putProfile(user, 'Original Customer Name').expect(200);
    await approveAsRunner(user);

    const existing = await request(server)
      .get('/v1/customer/profile')
      .set(authorization(user.token))
      .expect(200);
    expect(body<ProfileBody>(existing).fullName).toBe('Original Customer Name');

    const updated = await putProfile(user, 'Runner Customer Name').expect(200);
    expect(body<ProfileBody>(updated).fullName).toBe('Runner Customer Name');
  });

  it('allows an approved RUNNER to manage their own saved addresses', async () => {
    const user = await createUser();
    await putProfile(user).expect(200);
    await approveAsRunner(user);
    await createZone();

    const created = await postAddress(user, { label: 'Runner Home' }).expect(201);
    const addressId = body<AddressBody>(created).id;
    const list = await request(server)
      .get('/v1/customer/addresses')
      .set(authorization(user.token))
      .expect(200);
    expect(body<AddressBody[]>(list).map((item) => item.id)).toContain(addressId);

    await request(server)
      .patch(`/v1/customer/addresses/${addressId}`)
      .set(authorization(user.token))
      .send({ label: 'Runner Work', latitude: 31.25 })
      .expect(200);
    await request(server)
      .delete(`/v1/customer/addresses/${addressId}`)
      .set(authorization(user.token))
      .expect(204);
    await expect(prisma.address.count({ where: { id: addressId } })).resolves.toBe(0);
  });

  it('keeps address ownership isolation for approved RUNNER users', async () => {
    const runner = await createUser();
    const other = await createUser();
    await putProfile(runner).expect(200);
    await putProfile(other).expect(200);
    await approveAsRunner(runner);
    await createZone();
    const otherAddress = await postAddress(other).expect(201);
    const addressId = body<AddressBody>(otherAddress).id;

    const list = await request(server)
      .get('/v1/customer/addresses')
      .set(authorization(runner.token))
      .expect(200);
    expect(body<AddressBody[]>(list)).toEqual([]);
    await request(server)
      .patch(`/v1/customer/addresses/${addressId}`)
      .set(authorization(runner.token))
      .send({ label: 'Not Owned' })
      .expect(404);
    await request(server)
      .delete(`/v1/customer/addresses/${addressId}`)
      .set(authorization(runner.token))
      .expect(404);
  });

  it('does not grant ADMIN customer self-service access', async () => {
    const admin = await createUser('ADMIN');
    await request(server).get('/v1/customer/profile').set(authorization(admin.token)).expect(403);
    await request(server).get('/v1/customer/addresses').set(authorization(admin.token)).expect(403);
  });
});
