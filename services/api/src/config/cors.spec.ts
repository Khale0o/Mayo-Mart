import { Controller, Post, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { configureCors, parseCorsAllowedOrigins } from './cors';

@Controller('dev/session')
class CorsProbeController {
  @Post()
  public create(): object {
    return { ok: true };
  }
}

describe('API CORS boundary', () => {
  const flutterOrigin = 'http://localhost:8080';
  const adminOrigin = 'http://localhost:3001';
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CorsProbeController],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('v1');
    configureCors(app, `${flutterOrigin},http://localhost:8081,${adminOrigin}`);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([flutterOrigin, adminOrigin])('allows configured origin %s', async (origin) => {
    const response = await request(app.getHttpServer() as Parameters<typeof request>[0])
      .post('/v1/dev/session')
      .set('Origin', origin)
      .send({})
      .expect(201);
    expect(response.headers['access-control-allow-origin']).toBe(origin);
  });

  it('does not reflect an unknown origin', async () => {
    const response = await request(app.getHttpServer() as Parameters<typeof request>[0])
      .post('/v1/dev/session')
      .set('Origin', 'http://localhost:9999')
      .send({})
      .expect(201);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('handles the development-session preflight with required methods and headers', async () => {
    const response = await request(app.getHttpServer() as Parameters<typeof request>[0])
      .options('/v1/dev/session')
      .set('Origin', flutterOrigin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,authorization,idempotency-key')
      .expect(204);
    expect(response.headers['access-control-allow-origin']).toBe(flutterOrigin);
    expect(response.headers['access-control-allow-methods']).toContain('POST');
    const responseAllowedHeaders = response.headers['access-control-allow-headers'];
    expect(responseAllowedHeaders?.toLowerCase()).toContain('idempotency-key');
  });

  it('allows non-browser requests without an Origin header', async () => {
    await request(app.getHttpServer() as Parameters<typeof request>[0])
      .post('/v1/dev/session')
      .send({})
      .expect(201);
  });

  it('rejects wildcard and malformed production-style configuration', () => {
    expect(() => parseCorsAllowedOrigins('*')).toThrow('explicit origins');
    expect(() => parseCorsAllowedOrigins('https://example.com/path')).toThrow(
      'Invalid CORS origin',
    );
  });
});
