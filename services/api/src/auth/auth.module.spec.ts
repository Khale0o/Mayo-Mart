import { ConfigService } from '@nestjs/config';

import { selectTokenVerifier } from './auth.module';
import type { TokenVerifier } from './token-verifier';

const firebase = {} as TokenVerifier;
const development = {} as TokenVerifier;

function config(values: Record<string, string>): ConfigService {
  return new ConfigService(values);
}

describe('authentication verifier selection', () => {
  it('uses Firebase Admin in explicit development emulator mode', () => {
    expect(
      selectTokenVerifier(
        config({
          NODE_ENV: 'development',
          APP_ENV: 'development',
          AUTH_VERIFIER: 'DEV',
          FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
          FIREBASE_PROJECT_ID: 'mayo-market',
        }),
        firebase,
        development,
      ),
    ).toBe(firebase);
  });

  it('does not enable emulator verification in production', () => {
    expect(
      selectTokenVerifier(
        config({
          NODE_ENV: 'production',
          APP_ENV: 'development',
          AUTH_VERIFIER: 'DEV',
          FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
          FIREBASE_PROJECT_ID: 'mayo-market',
        }),
        firebase,
        development,
      ),
    ).toBe(development);
  });

  it('does not enable emulator verification for another project', () => {
    expect(
      selectTokenVerifier(
        config({
          NODE_ENV: 'development',
          APP_ENV: 'development',
          AUTH_VERIFIER: 'DEV',
          FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
          FIREBASE_PROJECT_ID: 'another-project',
        }),
        firebase,
        development,
      ),
    ).toBe(development);
  });
});
