import { createHmac, timingSafeEqual } from 'node:crypto';

import type { TokenIdentity } from './token-verifier';

export type DevelopmentPersona = 'CUSTOMER' | 'RUNNER' | 'ADMIN';

export const developmentPersonas: Record<
  DevelopmentPersona,
  TokenIdentity & { displayName: string }
> = {
  CUSTOMER: {
    provider: 'FIREBASE',
    subject: 'dev-customer',
    phoneNumber: '+201000000001',
    displayName: 'عميل التطوير',
  },
  RUNNER: {
    provider: 'FIREBASE',
    subject: 'dev-runner',
    phoneNumber: '+201000000002',
    displayName: 'مندوب التطوير',
  },
  ADMIN: {
    provider: 'FIREBASE',
    subject: 'dev-admin',
    phoneNumber: '+201000000003',
    displayName: 'مسؤول التطوير',
  },
};

interface DevelopmentTokenPayload {
  aud: 'city-runner-local';
  exp: number;
  iat: number;
  persona: DevelopmentPersona;
  sub: string;
}

const encode = (value: string): string => Buffer.from(value).toString('base64url');

export function signDevelopmentToken(
  persona: DevelopmentPersona,
  secret: string,
  now = Date.now(),
): { token: string; expiresAt: string } {
  const identity = developmentPersonas[persona];
  const expiresAt = new Date(now + 15 * 60 * 1000);
  const header = encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = encode(
    JSON.stringify({
      aud: 'city-runner-local',
      exp: Math.floor(expiresAt.getTime() / 1000),
      iat: Math.floor(now / 1000),
      persona,
      sub: identity.subject,
    } satisfies DevelopmentTokenPayload),
  );
  const content = `${header}.${payload}`;
  const signature = createHmac('sha256', secret).update(content).digest('base64url');
  return { token: `${content}.${signature}`, expiresAt: expiresAt.toISOString() };
}

export function verifyDevelopmentToken(
  token: string,
  secret: string,
  now = Date.now(),
): TokenIdentity {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Invalid development token');
  }
  const content = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(createHmac('sha256', secret).update(content).digest('base64url'));
  const actual = Buffer.from(parts[2]);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error('Invalid development token');
  }
  const payload = JSON.parse(
    Buffer.from(parts[1], 'base64url').toString('utf8'),
  ) as Partial<DevelopmentTokenPayload>;
  if (
    payload.aud !== 'city-runner-local' ||
    typeof payload.exp !== 'number' ||
    payload.exp <= Math.floor(now / 1000) ||
    !payload.persona ||
    !(payload.persona in developmentPersonas)
  ) {
    throw new Error('Expired development token');
  }
  const identity = developmentPersonas[payload.persona];
  if (payload.sub !== identity.subject) {
    throw new Error('Invalid development subject');
  }
  return identity;
}
