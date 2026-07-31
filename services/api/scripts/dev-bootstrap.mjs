import { config as loadEnvironment } from 'dotenv';
import pg from 'pg';

loadEnvironment({ path: new URL('../../../.env', import.meta.url) });

if (process.env.NODE_ENV === 'production') {
  throw new Error('Development fixtures are forbidden in production');
}
if (process.env.DEV_TOOLS_ENABLED !== 'true' || process.env.AUTH_VERIFIER !== 'DEV') {
  throw new Error('Set DEV_TOOLS_ENABLED=true and AUTH_VERIFIER=DEV before bootstrapping');
}

const ids = {
  customerUser: '10000000-0000-4000-8000-000000000001',
  customerProfile: '20000000-0000-4000-8000-000000000001',
  runnerUser: '10000000-0000-4000-8000-000000000002',
  runnerCustomerProfile: '20000000-0000-4000-8000-000000000002',
  runnerProfile: '30000000-0000-4000-8000-000000000002',
  adminUser: '10000000-0000-4000-8000-000000000003',
  vehicle: '40000000-0000-4000-8000-000000000002',
  homeAddress: '50000000-0000-4000-8000-000000000001',
  workAddress: '50000000-0000-4000-8000-000000000002',
  zone: '60000000-0000-4000-8000-000000000001',
  pricing: '70000000-0000-4000-8000-000000000001',
};

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  for (const user of [
    [ids.customerUser, '+201000000001', 'dev-customer', 'CUSTOMER'],
    [ids.runnerUser, '+201000000002', 'dev-runner', 'RUNNER'],
    [ids.adminUser, '+201000000003', 'dev-admin', 'ADMIN'],
  ]) {
    await client.query(
      `INSERT INTO users (id, phone, auth_provider, auth_subject, role, status, updated_at)
       VALUES ($1, $2, 'FIREBASE', $3, $4, 'ACTIVE', now())
       ON CONFLICT (id) DO UPDATE SET auth_provider = EXCLUDED.auth_provider,
         auth_subject = EXCLUDED.auth_subject, role = EXCLUDED.role, status = 'ACTIVE',
         updated_at = now()`,
      user,
    );
  }
  for (const profile of [
    [ids.customerProfile, ids.customerUser, 'عميل التطوير'],
    [ids.runnerCustomerProfile, ids.runnerUser, 'مندوب التطوير'],
  ]) {
    await client.query(
      `INSERT INTO customer_profiles (id, user_id, full_name, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, updated_at = now()`,
      profile,
    );
  }
  await client.query(
    `INSERT INTO runner_profiles
       (id, user_id, full_name, approval_status, availability_status, reviewed_at, reviewed_by_user_id, updated_at)
     VALUES ($1, $2, 'مندوب التطوير', 'APPROVED', 'OFFLINE', now(), $3, now())
     ON CONFLICT (id) DO UPDATE SET approval_status = 'APPROVED', availability_status = 'OFFLINE',
       reviewed_at = now(), reviewed_by_user_id = EXCLUDED.reviewed_by_user_id, updated_at = now()`,
    [ids.runnerProfile, ids.runnerUser, ids.adminUser],
  );
  await client.query(
    `INSERT INTO vehicles (id, runner_id, type, plate_number, maximum_weight_kg, status, updated_at)
     VALUES ($1, $2, 'MOTORCYCLE', 'DEV 1234', 25, 'ACTIVE', now())
     ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE', updated_at = now()`,
    [ids.vehicle, ids.runnerProfile],
  );
  await client.query(
    `INSERT INTO service_zones (id, name, status, boundary, updated_at)
     VALUES ($1, 'منطقة التجربة - وسط القاهرة', 'ACTIVE',
       ST_GeomFromText('POLYGON((31.20 30.00,31.30 30.00,31.30 30.10,31.20 30.10,31.20 30.00))', 4326), now())
     ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE', updated_at = now()`,
    [ids.zone],
  );
  for (const address of [
    [ids.homeAddress, 'البيت', 'ميدان التحرير، القاهرة', 30.0444, 31.2357],
    [ids.workAddress, 'الشغل', 'شارع قصر النيل، القاهرة', 30.046, 31.239],
  ]) {
    await client.query(
      `INSERT INTO addresses
       (id, customer_id, label, formatted_address, latitude, longitude, updated_at)
       VALUES ($1, $2, $3, $4, $5::numeric, $6::numeric, now())
       ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label,
         formatted_address = EXCLUDED.formatted_address,
         latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, updated_at = now()`,
      [address[0], ids.customerProfile, ...address.slice(1)],
    );
  }
  const activePricing = await client.query(
    `SELECT id FROM pricing_rules
     WHERE currency = 'EGP' AND status = 'ACTIVE' AND effective_from <= now()
       AND (effective_to IS NULL OR effective_to > now()) LIMIT 1`,
  );
  if (activePricing.rowCount === 0) {
    await client.query(
      `INSERT INTO pricing_rules
       (id, name, version, currency, status, base_fee, included_distance_meters,
        per_kilometer_fee, additional_stop_fee, shopping_service_fee, free_waiting_minutes,
        per_waiting_minute_fee, route_distance_multiplier, minimum_customer_total,
        effective_from, created_by_user_id, updated_at)
       VALUES ($1, 'تسعير التجربة المحلي', 1, 'EGP', 'ACTIVE', 25, 2000, 5, 10, 8, 5, 2, 1, 35,
         '2026-01-01T00:00:00Z', $2, now())
       ON CONFLICT (id) DO NOTHING`,
      [ids.pricing, ids.adminUser],
    );
  }
  await client.query('COMMIT');
  console.log('Development fixtures ready:', {
    customer: ids.customerUser,
    runner: ids.runnerUser,
    admin: ids.adminUser,
    serviceZone: ids.zone,
  });
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
