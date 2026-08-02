import Joi from 'joi';

export const environmentSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'staging', 'production')
    .default('development'),
  APP_ENV: Joi.string().valid('development', 'staging', 'production').optional(),
  CATALOG_DEMO_DATA_ENABLED: Joi.boolean().truthy('true').falsy('false').default(false),
  PORT: Joi.number().port().default(3000),
  CORS_ALLOWED_ORIGINS: Joi.string().trim().optional(),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .default('postgresql://city_runner:city_runner_local@localhost:5432/city_runner'),
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .default('redis://localhost:6379'),
  FIREBASE_PROJECT_ID: Joi.string().trim().min(1).optional(),
  FIREBASE_AUTH_EMULATOR_HOST: Joi.string().trim().min(1).optional(),
  AUTH_VERIFIER: Joi.string().valid('FIREBASE', 'DEV').default('FIREBASE'),
  DEV_TOOLS_ENABLED: Joi.boolean().truthy('true').falsy('false').default(false),
  DEV_AUTH_SECRET: Joi.string().min(32).optional(),
  PAYMENT_PROVIDER: Joi.string().valid('FAKE').default('FAKE'),
  PAYMENT_FAKE_SIMULATOR_ENABLED: Joi.boolean().truthy('true').falsy('false').default(false),
  RUNNER_HEARTBEAT_INTERVAL_SECONDS: Joi.number().integer().min(5).default(30),
  RUNNER_PRESENCE_TTL_SECONDS: Joi.number().integer().min(15).default(90),
  RUNNER_LOCATION_MAX_AGE_SECONDS: Joi.number().integer().min(10).default(120),
  RUNNER_LOCATION_FUTURE_SKEW_SECONDS: Joi.number().integer().min(0).default(30),
  DISPATCH_INITIAL_RADIUS_METERS: Joi.number().integer().min(100).default(3000),
  DISPATCH_RADIUS_EXPANSION_METERS: Joi.number().integer().min(0).default(2000),
  DISPATCH_OFFERS_PER_ROUND: Joi.number().integer().min(1).max(20).default(3),
  DISPATCH_OFFER_TTL_SECONDS: Joi.number().integer().min(5).default(30),
  DISPATCH_MAX_ROUNDS: Joi.number().integer().min(1).max(20).default(3),
  DISPATCH_RETRY_DELAY_SECONDS: Joi.number().integer().min(1).default(15),
}).custom((value: Record<string, unknown>, helpers) => {
  if (
    value.NODE_ENV === 'production' &&
    (value.AUTH_VERIFIER === 'DEV' ||
      value.DEV_TOOLS_ENABLED === true ||
      value.CATALOG_DEMO_DATA_ENABLED === true)
  ) {
    return helpers.error('any.invalid', {
      message:
        'Development authentication, tools, and demo catalog reads are forbidden in production',
    });
  }
  if (value.CATALOG_DEMO_DATA_ENABLED === true && value.APP_ENV !== 'development') {
    return helpers.error('any.invalid', {
      message: 'Demo catalog reads require APP_ENV=development',
    });
  }
  if (
    value.FIREBASE_AUTH_EMULATOR_HOST &&
    (value.NODE_ENV === 'production' ||
      value.APP_ENV !== 'development' ||
      value.FIREBASE_PROJECT_ID !== 'mayo-market')
  ) {
    return helpers.error('any.invalid', {
      message:
        'Firebase Authentication Emulator requires non-production NODE_ENV, APP_ENV=development, and FIREBASE_PROJECT_ID=mayo-market',
    });
  }
  const corsOrigins = value.CORS_ALLOWED_ORIGINS;
  if (typeof corsOrigins === 'string' && !hasOnlyExactCorsOrigins(corsOrigins)) {
    return helpers.error('any.invalid', {
      message: 'CORS_ALLOWED_ORIGINS must contain comma-separated exact HTTP(S) origins',
    });
  }
  if (
    (value.NODE_ENV === 'staging' || value.NODE_ENV === 'production') &&
    (typeof corsOrigins !== 'string' || corsOrigins.trim().length === 0)
  ) {
    return helpers.error('any.invalid', {
      message: 'Staging and production CORS require an explicit configured allowlist',
    });
  }
  if (
    (value.AUTH_VERIFIER === 'DEV' || value.DEV_TOOLS_ENABLED === true) &&
    (value.AUTH_VERIFIER !== 'DEV' ||
      value.DEV_TOOLS_ENABLED !== true ||
      typeof value.DEV_AUTH_SECRET !== 'string')
  ) {
    return helpers.error('any.invalid', {
      message: 'Development tools require DEV_TOOLS_ENABLED, AUTH_VERIFIER=DEV, and a secret',
    });
  }
  if (
    value.NODE_ENV === 'production' &&
    (value.PAYMENT_PROVIDER === 'FAKE' || value.PAYMENT_FAKE_SIMULATOR_ENABLED === true)
  ) {
    return helpers.error('any.invalid', {
      message: 'Fake payments and the payment simulator are forbidden in production',
    });
  }
  if (value.PAYMENT_FAKE_SIMULATOR_ENABLED === true && value.PAYMENT_PROVIDER !== 'FAKE') {
    return helpers.error('any.invalid', {
      message: 'The payment simulator requires PAYMENT_PROVIDER=FAKE',
    });
  }
  return value;
});

function hasOnlyExactCorsOrigins(value: string): boolean {
  const origins = value.split(',').map((origin) => origin.trim());
  if (origins.some((origin) => !origin || origin === '*')) return false;
  return origins.every((origin) => {
    try {
      const url = new URL(origin);
      return (
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        !url.username &&
        !url.password &&
        url.pathname === '/' &&
        !url.search &&
        !url.hash &&
        url.origin === origin
      );
    } catch {
      return false;
    }
  });
}
