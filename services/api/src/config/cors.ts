import type { INestApplication } from '@nestjs/common';

const allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const allowedHeaders = ['Content-Type', 'Authorization', 'Idempotency-Key'];

export function parseCorsAllowedOrigins(value: string | undefined): string[] {
  if (!value?.trim()) return [];

  return [...new Set(value.split(',').map((entry) => normalizeOrigin(entry)))];
}

export function configureCors(app: INestApplication, configuredOrigins: string | undefined): void {
  const allowedOrigins = new Set(parseCorsAllowedOrigins(configuredOrigins));
  if (allowedOrigins.size === 0) return;

  app.enableCors({
    allowedHeaders,
    credentials: false,
    methods: allowedMethods,
    optionsSuccessStatus: 204,
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (origin === undefined || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  });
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
