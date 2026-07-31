import { NotFoundException, ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { DevSessionController } from './dev-session.controller';
import { DevTokenVerifier } from './dev-token-verifier.service';

describe('development session boundary', () => {
  const secret = 'local-only-secret-with-at-least-32-characters';

  it('is unavailable by default and in production', () => {
    const configurations = [
      new ConfigService({ NODE_ENV: 'test', AUTH_VERIFIER: 'FIREBASE', DEV_TOOLS_ENABLED: false }),
      new ConfigService({
        NODE_ENV: 'production',
        AUTH_VERIFIER: 'DEV',
        DEV_TOOLS_ENABLED: true,
        DEV_AUTH_SECRET: secret,
      }),
    ];
    for (const config of configurations) {
      expect(() => new DevSessionController(config).create({ persona: 'CUSTOMER' })).toThrow(
        NotFoundException,
      );
    }
  });

  it('returns an expiring signed token only for a fixed local persona', () => {
    const controller = new DevSessionController(
      new ConfigService({
        NODE_ENV: 'test',
        AUTH_VERIFIER: 'DEV',
        DEV_TOOLS_ENABLED: true,
        DEV_AUTH_SECRET: secret,
      }),
    );
    const session = controller.create({ persona: 'ADMIN' });
    expect(session.token.split('.')).toHaveLength(3);
    expect(session.persona).toBe('ADMIN');
    expect(new Date(session.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('exposes only the validated persona field through the local HTTP endpoint', async () => {
    const app = await createTestApp({
      NODE_ENV: 'test',
      AUTH_VERIFIER: 'DEV',
      DEV_TOOLS_ENABLED: true,
      DEV_AUTH_SECRET: secret,
    });
    const server = app.getHttpServer() as unknown as Parameters<typeof request>[0];
    await request(server)
      .post('/v1/dev/session')
      .send({ persona: 'CUSTOMER', userId: 'arbitrary', role: 'ADMIN' })
      .expect(400);
    const response = await request(server)
      .post('/v1/dev/session')
      .send({ persona: 'CUSTOMER' })
      .expect(201);
    expect(response.body).toEqual(
      expect.objectContaining({ persona: 'CUSTOMER', displayName: 'عميل التطوير' }),
    );
    await app.close();
  });

  it('keeps the development verifier unavailable in production', async () => {
    const verifier = new DevTokenVerifier(
      new ConfigService({
        NODE_ENV: 'production',
        AUTH_VERIFIER: 'DEV',
        DEV_TOOLS_ENABLED: true,
        DEV_AUTH_SECRET: secret,
      }),
    );
    await expect(verifier.verify('not-a-token')).rejects.toThrow(
      'Development verifier unavailable',
    );
  });
});

async function createTestApp(configuration: Record<string, unknown>): Promise<INestApplication> {
  const module = await Test.createTestingModule({
    controllers: [DevSessionController],
    providers: [{ provide: ConfigService, useValue: new ConfigService(configuration) }],
  }).compile();
  const app = module.createNestApplication();
  app.setGlobalPrefix('v1');
  app.useGlobalPipes(
    new ValidationPipe({ forbidNonWhitelisted: true, transform: true, whitelist: true }),
  );
  await app.init();
  return app;
}
