import {
  Controller,
  Get,
  INestApplication,
  Module,
  ValidationPipe,
  UseGuards,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AuthModule } from '../src/auth/auth.module';
import { AuthenticationGuard } from '../src/auth/authentication.guard';
import { FirebaseTokenVerifier } from '../src/auth/firebase-token-verifier.service';
import { Roles } from '../src/auth/roles.decorator';
import { RolesGuard } from '../src/auth/roles.guard';
import { TOKEN_VERIFIER, type TokenIdentity, type TokenVerifier } from '../src/auth/token-verifier';
import { PrismaService } from '../src/database/prisma.service';

@Controller('_test/rbac')
@UseGuards(AuthenticationGuard, RolesGuard)
class RbacTestController {
  @Get()
  @Roles('ADMIN')
  public probe(): { allowed: true } {
    return { allowed: true };
  }
}

@Module({
  imports: [AuthModule],
  controllers: [RbacTestController],
})
class RbacTestModule {}

class FakeTokenVerifier implements TokenVerifier {
  private readonly outcomes = new Map<string, TokenIdentity | Error>();

  public accept(token: string, identity: TokenIdentity): void {
    this.outcomes.set(token, identity);
  }

  public reject(token: string): void {
    this.outcomes.set(token, new Error('fake invalid or expired token'));
  }

  public reset(): void {
    this.outcomes.clear();
  }

  public verify(token: string): Promise<TokenIdentity> {
    const outcome = this.outcomes.get(token);
    if (!outcome || outcome instanceof Error) {
      return Promise.reject(outcome ?? new Error('unknown fake token'));
    }
    return Promise.resolve(outcome);
  }
}

describe('authentication foundation', () => {
  const fakeVerifier = new FakeTokenVerifier();
  let app: INestApplication;
  let httpServer: Server;
  let prisma: PrismaService;
  let sequence = 0;

  interface UserResponse {
    id: string;
    phone: string;
    role: string;
    status: string;
  }

  interface ErrorResponse {
    message: string;
  }

  const responseBody = <T>(response: request.Response): T => response.body as T;

  const nextIdentity = (): {
    token: string;
    identity: Required<TokenIdentity>;
  } => {
    sequence += 1;
    const suffix = sequence.toString().padStart(7, '0');
    return {
      token: `valid-token-${suffix}`,
      identity: {
        provider: 'FIREBASE',
        subject: `firebase-subject-${suffix}`,
        phoneNumber: `+1555${suffix}`,
      },
    };
  };

  const accept = (fixture: ReturnType<typeof nextIdentity>): void => {
    fakeVerifier.accept(fixture.token, fixture.identity);
  };

  const sync = (
    fixture: ReturnType<typeof nextIdentity>,
    body: Record<string, unknown> = {},
  ): request.Test =>
    request(httpServer)
      .post('/v1/auth/sync')
      .set('Authorization', `Bearer ${fixture.token}`)
      .send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, RbacTestModule],
    })
      .overrideProvider(TOKEN_VERIFIER)
      .useValue(fakeVerifier)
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
    httpServer = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
  });

  afterEach(async () => {
    fakeVerifier.reset();
    await prisma.user.deleteMany({
      where: { phone: { startsWith: '+1555' } },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 401 when the bearer token is missing', async () => {
    await request(httpServer).post('/v1/auth/sync').send({}).expect(401);
  });

  it.each(['Basic abc', 'Bearer', 'Bearer one two'])(
    'returns 401 for malformed authorization header %s',
    async (authorization) => {
      await request(httpServer)
        .post('/v1/auth/sync')
        .set('Authorization', authorization)
        .send({})
        .expect(401);
    },
  );

  it('returns 401 when the verifier rejects the token', async () => {
    fakeVerifier.reject('invalid-token');

    await request(httpServer)
      .post('/v1/auth/sync')
      .set('Authorization', 'Bearer invalid-token')
      .send({})
      .expect(401);
  });

  it('returns 401 when the verified token has no phone identity', async () => {
    fakeVerifier.accept('missing-phone', {
      provider: 'FIREBASE',
      subject: 'firebase-subject-missing-phone',
    });

    await request(httpServer)
      .post('/v1/auth/sync')
      .set('Authorization', 'Bearer missing-phone')
      .send({})
      .expect(401);
  });

  it('creates one ACTIVE CUSTOMER from verified identity data', async () => {
    const fixture = nextIdentity();
    accept(fixture);

    const response = await sync(fixture).expect(200);

    expect(responseBody<UserResponse>(response)).toMatchObject({
      phone: fixture.identity.phoneNumber,
      role: 'CUSTOMER',
      status: 'ACTIVE',
      customerProfile: null,
      runnerProfile: null,
    });
    expect(responseBody<UserResponse>(response)).not.toHaveProperty('authSubject');
    expect(responseBody<UserResponse>(response)).not.toHaveProperty('authProvider');
    await expect(
      prisma.user.count({
        where: {
          authProvider: 'FIREBASE',
          authSubject: fixture.identity.subject,
        },
      }),
    ).resolves.toBe(1);
  });

  it('is idempotent when the same identity synchronizes repeatedly', async () => {
    const fixture = nextIdentity();
    accept(fixture);

    const first = await sync(fixture).expect(200);
    const second = await sync(fixture).expect(200);

    expect(responseBody<UserResponse>(second).id).toBe(responseBody<UserResponse>(first).id);
    await expect(
      prisma.user.count({ where: { phone: fixture.identity.phoneNumber } }),
    ).resolves.toBe(1);
  });

  it('links an exact-phone existing user without changing role or status', async () => {
    const fixture = nextIdentity();
    accept(fixture);
    const existing = await prisma.user.create({
      data: {
        phone: fixture.identity.phoneNumber,
        role: 'SUPPORT',
        status: 'ACTIVE',
      },
    });

    const response = await sync(fixture).expect(200);

    expect(responseBody<UserResponse>(response)).toMatchObject({
      id: existing.id,
      role: 'SUPPORT',
      status: 'ACTIVE',
    });
  });

  it('takes the phone only from the verified token', async () => {
    const fixture = nextIdentity();
    accept(fixture);

    const response = await sync(fixture).expect(200);

    expect(responseBody<UserResponse>(response).phone).toBe(fixture.identity.phoneNumber);
  });

  it('rejects request fields and cannot escalate role or status', async () => {
    const fixture = nextIdentity();
    accept(fixture);

    await sync(fixture, {
      phone: '+15559999999',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      userId: 'attacker-selected',
    }).expect(400);

    await expect(
      prisma.user.count({ where: { authSubject: fixture.identity.subject } }),
    ).resolves.toBe(0);
  });

  it('/auth/me returns the safe database user', async () => {
    const fixture = nextIdentity();
    accept(fixture);
    const synchronized = await sync(fixture).expect(200);

    const response = await request(httpServer)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${fixture.token}`)
      .expect(200);

    expect(responseBody<UserResponse>(response)).toMatchObject({
      id: responseBody<UserResponse>(synchronized).id,
      phone: fixture.identity.phoneNumber,
      role: 'CUSTOMER',
      status: 'ACTIVE',
    });
    expect(responseBody<UserResponse>(response)).not.toHaveProperty('authSubject');
    expect(responseBody<UserResponse>(response)).not.toHaveProperty('auditLogs');
  });

  it.each(['SUSPENDED', 'DELETED'] as const)(
    'blocks a %s database user from authenticated endpoints',
    async (status) => {
      const fixture = nextIdentity();
      accept(fixture);
      const synchronized = await sync(fixture).expect(200);
      await prisma.user.update({
        where: { id: responseBody<UserResponse>(synchronized).id },
        data: { status },
      });

      await request(httpServer)
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${fixture.token}`)
        .expect(401);
    },
  );

  it.each([
    ['SUSPENDED', 'ACCOUNT_SUSPENDED'],
    ['DELETED', 'ACCOUNT_DELETED'],
  ] as const)(
    'returns safe %s sync state code without exposing identity data',
    async (status, code) => {
      const fixture = nextIdentity();
      accept(fixture);
      const synchronized = await sync(fixture).expect(200);
      await prisma.user.update({
        where: { id: responseBody<UserResponse>(synchronized).id },
        data: { status },
      });

      const response = await sync(fixture).expect(401);

      expect(response.body).toMatchObject({ code, message: 'Authentication required' });
      expect(JSON.stringify(response.body)).not.toContain(fixture.identity.subject);
    },
  );

  it('returns 403 when the database role is insufficient', async () => {
    const fixture = nextIdentity();
    accept(fixture);
    await sync(fixture).expect(200);

    await request(httpServer)
      .get('/v1/_test/rbac')
      .set('Authorization', `Bearer ${fixture.token}`)
      .expect(403);
  });

  it('rejects an identity linked to a different phone', async () => {
    const original = nextIdentity();
    const conflicting = nextIdentity();
    await prisma.user.create({
      data: {
        phone: original.identity.phoneNumber,
        authProvider: 'FIREBASE',
        authSubject: original.identity.subject,
      },
    });
    fakeVerifier.accept(conflicting.token, {
      ...conflicting.identity,
      subject: original.identity.subject,
    });

    const response = await sync(conflicting).expect(409);

    expect(responseBody<ErrorResponse>(response).message).toBe(
      'Authentication identity is linked to a different phone',
    );
    expect(JSON.stringify(responseBody<ErrorResponse>(response))).not.toContain(
      'users_auth_provider_auth_subject_key',
    );
  });

  it('rejects a phone linked to a different identity', async () => {
    const fixture = nextIdentity();
    await prisma.user.create({
      data: {
        phone: fixture.identity.phoneNumber,
        authProvider: 'FIREBASE',
        authSubject: 'different-firebase-subject',
      },
    });
    accept(fixture);

    const response = await sync(fixture).expect(409);

    expect(responseBody<ErrorResponse>(response).message).toBe(
      'Phone is linked to a different authentication identity',
    );
  });

  it('does not create duplicates during concurrent synchronization', async () => {
    const fixture = nextIdentity();
    accept(fixture);

    const responses = await Promise.all(Array.from({ length: 6 }, () => sync(fixture)));

    expect(responses.every((response) => response.status === 200)).toBe(true);
    expect(new Set(responses.map((response) => responseBody<UserResponse>(response).id)).size).toBe(
      1,
    );
    await expect(
      prisma.user.count({ where: { phone: fixture.identity.phoneNumber } }),
    ).resolves.toBe(1);
  });
});
import type { Server } from 'node:http';
