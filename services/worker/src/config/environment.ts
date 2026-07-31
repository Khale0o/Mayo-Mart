import Joi from 'joi';

export const environmentSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .default('redis://localhost:6379'),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .default('postgresql://city_runner:city_runner_local@localhost:5432/city_runner'),
  OUTBOX_POLL_INTERVAL_MS: Joi.number().integer().min(250).default(2000),
  OUTBOX_STALE_LOCK_SECONDS: Joi.number().integer().min(5).default(60),
  OUTBOX_MAX_ATTEMPTS: Joi.number().integer().min(1).default(8),
  DISPATCH_INITIAL_RADIUS_METERS: Joi.number().integer().min(100).default(3000),
  DISPATCH_RADIUS_EXPANSION_METERS: Joi.number().integer().min(0).default(2000),
  DISPATCH_OFFERS_PER_ROUND: Joi.number().integer().min(1).max(20).default(3),
  DISPATCH_OFFER_TTL_SECONDS: Joi.number().integer().min(5).default(30),
  DISPATCH_MAX_ROUNDS: Joi.number().integer().min(1).max(20).default(3),
  DISPATCH_RETRY_DELAY_SECONDS: Joi.number().integer().min(1).default(15),
  RUNNER_RECONCILIATION_INTERVAL_MS: Joi.number().integer().min(1000).default(30000),
});
