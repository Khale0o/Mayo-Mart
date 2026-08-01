import { Controller, Post, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { configureCors, isCorsOriginAllowed, parseCorsAllowedOrigins } from './cors';

@Controller('auth/sync')
class CorsProbeController {
  @Post()
  public create(): object {
    return { ok: true };
  }
}

describe('API CORS boundary', () => {
  const flutterOrigin = 'http://localhost:65240';
  const loopbackOrigin = 'http://127.0.0.1:49152';
  const adminOrigin = 'http://localhost:3001';
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CorsProbeController],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('v1');
    configureCors(app, adminOrigin, 'development');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([flutterOrigin, loopbackOrigin, adminOrigin])(
    'allows development origin %s',
    async (origin) => {
      const response = await request(app.getHttpServer() as Parameters<typeof request>[0])
        .post('/v1/auth/sync')
        .set('Origin', origin)
        .send({})
        .expect(201);
      expect(response.headers['access-control-allow-origin']).toBe(origin);
    },
  );

  it('does not reflect an unknown origin', async () => {
    const response = await request(app.getHttpServer() as Parameters<typeof request>[0])
      .post('/v1/auth/sync')
      .set('Origin', 'https://unknown.example')
      .send({})
      .expect(201);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('handles the development-session preflight with required methods and headers', async () => {
    const response = await request(app.getHttpServer() as Parameters<typeof request>[0])
      .options('/v1/auth/sync')
      .set('Origin', flutterOrigin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization,idempotency-key')
      .expect(204);
    expect(response.headers['access-control-allow-origin']).toBe(flutterOrigin);
    expect(response.headers['access-control-allow-methods']).toContain('POST');
    const responseAllowedHeaders = response.headers['access-control-allow-headers'];
    expect(responseAllowedHeaders?.toLowerCase()).toContain('authorization');
    expect(responseAllowedHeaders?.toLowerCase()).toContain('content-type');
    expect(responseAllowedHeaders?.toLowerCase()).toContain('idempotency-key');
  });

  it('allows non-browser requests without an Origin header', async () => {
    await request(app.getHttpServer() as Parameters<typeof request>[0])
      .post('/v1/auth/sync')
      .send({})
      .expect(201);
  });

  it('rejects wildcard and malformed production-style configuration', () => {
    expect(() => parseCorsAllowedOrigins('*')).toThrow('explicit origins');
    expect(() => parseCorsAllowedOrigins('https://example.com/path')).toThrow(
      'Invalid CORS origin',
    );
  });

  it('does not allow arbitrary localhost or wildcard origins in production', () => {
    const productionOrigins = new Set(parseCorsAllowedOrigins('https://customer.example'));
    expect(isCorsOriginAllowed('http://localhost:65240', productionOrigins, false)).toBe(false);
    expect(isCorsOriginAllowed('http://127.0.0.1:49152', productionOrigins, false)).toBe(false);
    expect(isCorsOriginAllowed('https://customer.example', productionOrigins, false)).toBe(true);
    expect(() => parseCorsAllowedOrigins('*')).toThrow('explicit origins');
  });
});
