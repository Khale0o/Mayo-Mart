import type { INestApplication } from '@nestjs/common';

const allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const allowedHeaders = ['Content-Type', 'Authorization', 'Idempotency-Key'];

export function parseCorsAllowedOrigins(value: string | undefined): string[] {
  if (!value?.trim()) return [];

  return [...new Set(value.split(',').map((entry) => normalizeOrigin(entry)))];
}

export function configureCors(
  app: INestApplication,
  configuredOrigins: string | undefined,
  environment = 'development',
): void {
  const allowedOrigins = new Set(parseCorsAllowedOrigins(configuredOrigins));
  const allowDevelopmentLocalhost = environment === 'development' || environment === 'test';

  app.enableCors({
    allowedHeaders,
    credentials: false,
    methods: allowedMethods,
    optionsSuccessStatus: 204,
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (isCorsOriginAllowed(origin, allowedOrigins, allowDevelopmentLocalhost)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  });
}

export function isCorsOriginAllowed(
  origin: string | undefined,
  allowedOrigins: ReadonlySet<string>,
  allowDevelopmentLocalhost: boolean,
): boolean {
  return (
    origin === undefined ||
    allowedOrigins.has(origin) ||
    (allowDevelopmentLocalhost && isLocalDevelopmentOrigin(origin))
  );
}

function isLocalDevelopmentOrigin(origin: string): boolean {
  return /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/u.test(origin);
}

function normalizeOrigin(value: string): string {
  const candidate = value.trim();
  if (!candidate || candidate === '*') {
    throw new Error('CORS_ALLOWED_ORIGINS must contain explicit origins');
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error(`Invalid CORS origin: ${candidate}`);
  }
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.origin !== candidate
  ) {
    throw new Error(`Invalid CORS origin: ${candidate}`);
  }
  return url.origin;
}
