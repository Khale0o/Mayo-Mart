import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DecodedIdToken } from 'firebase-admin/auth';

import {
  type FirebaseAdminAuthFactory,
  FirebaseTokenVerifier,
} from './firebase-token-verifier.service';

const unsignedToken = 'unsigned-emulator-token';

function config(values: Record<string, string>): ConfigService {
  return new ConfigService(values);
}

function decoded(overrides: Partial<DecodedIdToken> = {}): DecodedIdToken {
  return {
    aud: 'mayo-market',
    auth_time: 1,
    exp: 2,
    firebase: { identities: {}, sign_in_provider: 'phone' },
    iat: 1,
    iss: 'https://securetoken.google.com/mayo-market',
    sub: 'safe-subject',
    uid: 'safe-subject',
    phone_number: '+15550100000',
    ...overrides,
  };
}

function factory(result: DecodedIdToken | Error): FirebaseAdminAuthFactory {
  return () =>
    Promise.resolve({
      verifyIdToken: jest.fn(() =>
        result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
      ),
    });
}

function adminError(code: string): Error & { code: string } {
  return Object.assign(new Error('Firebase Admin rejected token'), { code });
}

describe('FirebaseTokenVerifier emulator boundary', () => {
  const originalEmulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalEmulatorHost === undefined) {
      delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    } else {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = originalEmulatorHost;
    }
  });

  it('accepts an emulator token through Admin only in explicit development emulator mode', async () => {
    const verifier = new FirebaseTokenVerifier(
      config({
        NODE_ENV: 'development',
        APP_ENV: 'development',
        FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
        FIREBASE_PROJECT_ID: 'mayo-market',
      }),
      factory(decoded()),
    );

    await expect(verifier.verify(unsignedToken)).resolves.toMatchObject({
      provider: 'FIREBASE',
      phoneNumber: '+15550100000',
    });
    expect(process.env.FIREBASE_AUTH_EMULATOR_HOST).toBe('127.0.0.1:9099');
  });

  it.each([
    ['emulator disabled', { NODE_ENV: 'development', APP_ENV: 'development' }],
    ['production', { NODE_ENV: 'production', APP_ENV: 'production' }],
  ])('rejects an unsigned token when %s', async (_label, values) => {
    const verifier = new FirebaseTokenVerifier(
      config({ ...values, FIREBASE_PROJECT_ID: 'mayo-market' }),
      factory(adminError('auth/argument-error')),
    );
    await expect(verifier.verify(unsignedToken)).rejects.toMatchObject({
      code: 'auth/argument-error',
    });
  });

  it('rejects a project mismatch through Firebase Admin verification', async () => {
    const verifier = new FirebaseTokenVerifier(
      config({ NODE_ENV: 'development', APP_ENV: 'development', FIREBASE_PROJECT_ID: 'other' }),
      factory(adminError('auth/argument-error')),
    );
    await expect(verifier.verify(unsignedToken)).rejects.toMatchObject({
      code: 'auth/argument-error',
    });
  });

  it('rejects a verified token without a phone identity', async () => {
    const verifier = new FirebaseTokenVerifier(
      config({
        NODE_ENV: 'development',
        APP_ENV: 'development',
        FIREBASE_PROJECT_ID: 'mayo-market',
      }),
      factory(decoded({ phone_number: undefined })),
    );
    await expect(verifier.verify('signed-token')).rejects.toThrow('no phone number');
  });

  it('rejects malformed tokens through Firebase Admin', async () => {
    const verifier = new FirebaseTokenVerifier(
      config({
        NODE_ENV: 'development',
        APP_ENV: 'development',
        FIREBASE_PROJECT_ID: 'mayo-market',
      }),
      factory(adminError('auth/argument-error')),
    );
    await expect(verifier.verify('malformed')).rejects.toMatchObject({
      code: 'auth/argument-error',
    });
  });

  it('never includes token contents in safe rejection diagnostics', async () => {
    const warning = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const verifier = new FirebaseTokenVerifier(
      config({
        NODE_ENV: 'development',
        APP_ENV: 'development',
        FIREBASE_PROJECT_ID: 'mayo-market',
      }),
      factory(adminError('auth/id-token-expired')),
    );

    await expect(verifier.verify(unsignedToken)).rejects.toBeDefined();
    expect(JSON.stringify(warning.mock.calls)).not.toContain(unsignedToken);
    expect(JSON.stringify(warning.mock.calls)).toContain('auth/id-token-expired');
  });
});
