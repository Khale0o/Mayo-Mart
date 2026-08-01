import { environmentSchema } from './environment';

describe('payment environment safety', () => {
  it('rejects the fake provider and simulator in production', () => {
    expect(
      environmentSchema.validate({
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'FAKE',
        PAYMENT_FAKE_SIMULATOR_ENABLED: false,
      }).error,
    ).toBeDefined();
    expect(
      environmentSchema.validate({
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'FAKE',
        PAYMENT_FAKE_SIMULATOR_ENABLED: true,
      }).error,
    ).toBeDefined();
  });

  it('allows the explicitly enabled fake simulator only outside production', () => {
    expect(
      environmentSchema.validate({
        NODE_ENV: 'test',
        PAYMENT_PROVIDER: 'FAKE',
        PAYMENT_FAKE_SIMULATOR_ENABLED: true,
      }).error,
    ).toBeUndefined();
  });
});

describe('development authentication safety', () => {
  const secret = 'local-only-secret-with-at-least-32-characters';

  it('is disabled by default and rejects every production combination', () => {
    expect(
      environmentSchema.validate({ NODE_ENV: 'test', PAYMENT_PROVIDER: 'FAKE' }).value,
    ).toMatchObject({ AUTH_VERIFIER: 'FIREBASE', DEV_TOOLS_ENABLED: false });
    expect(
      environmentSchema.validate({
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'STRIPE',
        AUTH_VERIFIER: 'DEV',
        DEV_TOOLS_ENABLED: true,
        DEV_AUTH_SECRET: secret,
      }).error,
    ).toBeDefined();
    expect(
      environmentSchema.validate({
        NODE_ENV: 'production',
        PAYMENT_PROVIDER: 'STRIPE',
        AUTH_VERIFIER: 'FIREBASE',
        DEV_TOOLS_ENABLED: true,
        DEV_AUTH_SECRET: secret,
      }).error,
    ).toBeDefined();
  });

  it('requires all local development controls together', () => {
    expect(
      environmentSchema.validate({
        NODE_ENV: 'test',
        AUTH_VERIFIER: 'DEV',
        DEV_TOOLS_ENABLED: true,
        DEV_AUTH_SECRET: secret,
      }).error,
    ).toBeUndefined();
    expect(
      environmentSchema.validate({
        NODE_ENV: 'test',
        AUTH_VERIFIER: 'DEV',
        DEV_TOOLS_ENABLED: false,
        DEV_AUTH_SECRET: secret,
      }).error,
    ).toBeDefined();
  });
});

describe('production CORS safety', () => {
  const production = {
    NODE_ENV: 'production',
    PAYMENT_PROVIDER: 'STRIPE',
    AUTH_VERIFIER: 'FIREBASE',
    DEV_TOOLS_ENABLED: false,
  };

  it('requires an explicit allowlist and never accepts a wildcard', () => {
    expect(environmentSchema.validate(production).error).toBeDefined();
    expect(
      environmentSchema.validate({
        ...production,
        CORS_ALLOWED_ORIGINS: '*',
      }).error,
    ).toBeDefined();
    expect(
      environmentSchema.validate({
        ...production,
        NODE_ENV: 'staging',
        PAYMENT_PROVIDER: 'FAKE',
        CORS_ALLOWED_ORIGINS: 'https://customer.example',
      }).error,
    ).toBeUndefined();
  });
});
