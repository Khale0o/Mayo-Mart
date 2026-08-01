import { config as loadEnvironment } from 'dotenv';
import pg from 'pg';

loadEnvironment({ path: new URL('../../../.env', import.meta.url) });

if (process.env.APP_ENV !== 'development' || process.env.NODE_ENV === 'production') {
  throw new Error('Development address seed requires APP_ENV=development outside production');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query(`
    INSERT INTO phases (code, city_code, name_ar, classification, updated_at)
    VALUES ('DEMO_PHASE', 'MAYO_15', 'مرحلة تجريبية', 'DEMO', CURRENT_TIMESTAMP)
    ON CONFLICT (code) DO UPDATE SET name_ar = EXCLUDED.name_ar, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO neighborhoods (code, phase_code, name_ar, classification, updated_at)
    VALUES ('DEMO_NEIGHBORHOOD', 'DEMO_PHASE', 'مجاورة تجريبية', 'DEMO', CURRENT_TIMESTAMP)
    ON CONFLICT (code) DO UPDATE SET name_ar = EXCLUDED.name_ar, updated_at = CURRENT_TIMESTAMP;

    INSERT INTO service_zones (
      code, city_code, name, status, coverage_state, priority, classification, boundary, updated_at
    ) VALUES (
      'DEMO_AVAILABLE_ZONE', 'MAYO_15', 'DEMO synthetic coverage zone', 'ACTIVE',
      'AVAILABLE', 0, 'DEMO',
      ST_Multi(ST_GeomFromText('POLYGON((30 30, 32 30, 32 32, 30 32, 30 30))', 4326)),
      CURRENT_TIMESTAMP
    )
    ON CONFLICT (code) DO UPDATE SET
      boundary = EXCLUDED.boundary,
      status = EXCLUDED.status,
      coverage_state = EXCLUDED.coverage_state,
      updated_at = CURRENT_TIMESTAMP;
  `);
  await client.query('COMMIT');
  process.stdout.write('Seeded clearly labeled synthetic Phase 3A development data.\n');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
