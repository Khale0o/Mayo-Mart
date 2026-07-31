import { randomUUID } from 'node:crypto';

import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Queue } from 'bullmq';
import { Pool } from 'pg';
import { createClient } from 'redis';

import { DISPATCH_QUEUE, OUTBOX_QUEUE } from './queue.constants';
import type { WorkerModule as WorkerModuleClass } from './worker.module';

const integration = process.env.RUN_WORKER_INTEGRATION === 'true' ? describe : describe.skip;

integration('worker outbox, dispatch, and reconciliation integration', () => {
  jest.setTimeout(30_000);
  const userId = randomUUID();
  const customerId = randomUUID();
  const orderId = randomUUID();
  const stopId = randomUUID();
  const zoneId = randomUUID();
  const runnerUserId = randomUUID();
  const runnerId = randomUUID();
  const outboxId = randomUUID();
  let app: INestApplicationContext;
  let pool: Pool;

  const waitFor = async (predicate: () => Promise<boolean>): Promise<void> => {
    const deadline = Date.now() + 12_000;
    while (Date.now() < deadline) {
      if (await predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Timed out waiting for worker integration state');
  };

  beforeAll(async () => {
    process.env.OUTBOX_POLL_INTERVAL_MS = '250';
    process.env.RUNNER_RECONCILIATION_INTERVAL_MS = '1000';
    process.env.DISPATCH_MAX_ROUNDS = '1';
    process.env.DISPATCH_RETRY_DELAY_SECONDS = '1';
    process.env.DISPATCH_OFFER_TTL_SECONDS = '5';
    process.env.LOG_LEVEL = 'silent';
    const { WorkerModule } = jest.requireActual<{
      WorkerModule: typeof WorkerModuleClass;
    }>('./worker.module');
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    await pool.query(
      `
      INSERT INTO service_zones (id, name, status, boundary, updated_at)
      VALUES ($1, $2, 'ACTIVE',
        ST_Multi(ST_GeomFromText('POLYGON((30 30,32 30,32 32,30 32,30 30))', 4326)),
        NOW())
      `,
      [zoneId, `Worker Phase 3B ${zoneId}`],
    );
    await pool.query(
      `INSERT INTO users (id, phone, role, status, updated_at)
       VALUES ($1, $2, 'CUSTOMER', 'ACTIVE', NOW()),
              ($3, $4, 'RUNNER', 'ACTIVE', NOW())`,
      [userId, '+1666000000001', runnerUserId, '+1666000000002'],
    );
    await pool.query(
      `INSERT INTO customer_profiles (id, user_id, full_name, updated_at)
       VALUES ($1, $2, 'Worker Customer', NOW())`,
      [customerId, userId],
    );
    await pool.query(
      `
      INSERT INTO runner_profiles (
        id, user_id, full_name, approval_status, availability_status,
        current_service_zone_id, updated_at
      )
      VALUES ($1, $2, 'Stale Worker Runner', 'APPROVED', 'ONLINE', $3, NOW())
      `,
      [runnerId, runnerUserId, zoneId],
    );
    await pool.query(
      `
      INSERT INTO orders (
        id, customer_user_id, customer_id, delivery_formatted_address,
        delivery_latitude, delivery_longitude, status, payment_status, currency, updated_at
      )
      VALUES ($1, $2, $3, 'Worker private delivery', 31.2, 31.2,
        'PAYMENT_CONFIRMED', 'PAID', 'EGP', NOW())
      `,
      [orderId, userId, customerId],
    );
    await pool.query(
      `
      INSERT INTO order_stops (
        id, order_id, sequence, task_type, title, formatted_address,
        latitude, longitude, updated_at
      )
      VALUES ($1, $2, 1, 'DOCUMENT', 'Worker stop', 'Worker private stop', 31, 31, NOW())
      `,
      [stopId, orderId],
    );
    await pool.query(
      `
      INSERT INTO outbox_events (
        id, event_type, aggregate_type, aggregate_id, deduplication_key, payload,
        status, locked_at
      )
      VALUES ($1, 'ORDER_PAYMENT_CONFIRMED', 'Order', $2::uuid, $3,
        jsonb_build_object('orderId', ($2::uuid)::text),
        'PROCESSING', NOW() - INTERVAL '5 minutes')
      `,
      [outboxId, orderId, `worker-order-payment-confirmed:${orderId}`],
    );
    app = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
  });

  afterAll(async () => {
    await app?.close();
    const connection = { host: 'localhost', port: 6379 };
    for (const name of [OUTBOX_QUEUE, DISPATCH_QUEUE]) {
      const queue = new Queue(name, { connection });
      await queue.obliterate({ force: true });
      await queue.close();
    }
    const redis = createClient({ url: process.env.REDIS_URL ?? 'redis://localhost:6379' });
    await redis.connect();
    for (const key of await redis.keys('runner:presence:*')) await redis.del(key);
    await redis.quit();
    await pool.query('ALTER TABLE order_status_history DISABLE TRIGGER USER');
    await pool.query('ALTER TABLE audit_logs DISABLE TRIGGER USER');
    await pool.query('DELETE FROM dispatch_offers WHERE order_id = $1', [orderId]);
    await pool.query('DELETE FROM order_assignments WHERE order_id = $1', [orderId]);
    await pool.query('DELETE FROM dispatch_runs WHERE order_id = $1', [orderId]);
    await pool.query('DELETE FROM outbox_events WHERE id = $1', [outboxId]);
    await pool.query('DELETE FROM order_status_history WHERE order_id = $1', [orderId]);
    await pool.query(
      `DELETE FROM audit_logs
       WHERE action = 'dispatch.manual_review' AND after_data->>'orderId' = $1`,
      [orderId],
    );
    await pool.query('DELETE FROM orders WHERE id = $1', [orderId]);
    await pool.query('DELETE FROM runner_profiles WHERE id = $1', [runnerId]);
    await pool.query('DELETE FROM customer_profiles WHERE id = $1', [customerId]);
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[userId, runnerUserId]]);
    await pool.query('DELETE FROM service_zones WHERE id = $1', [zoneId]);
    await pool.query('ALTER TABLE order_status_history ENABLE TRIGGER USER');
    await pool.query('ALTER TABLE audit_logs ENABLE TRIGGER USER');
    await pool.end();
  });

  it('publishes once, dispatches idempotently, falls back, and reconciles stale presence', async () => {
    await waitFor(async () => {
      const result = await pool.query<{ status: string }>(
        'SELECT status FROM outbox_events WHERE id = $1',
        [outboxId],
      );
      return result.rows[0]?.status === 'PROCESSED';
    });
    await waitFor(async () => {
      const result = await pool.query<{ status: string }>(
        'SELECT status FROM dispatch_runs WHERE order_id = $1',
        [orderId],
      );
      return result.rows[0]?.status === 'MANUAL_REVIEW';
    });
    await waitFor(async () => {
      const result = await pool.query<{ availability_status: string }>(
        'SELECT availability_status FROM runner_profiles WHERE id = $1',
        [runnerId],
      );
      return result.rows[0]?.availability_status === 'OFFLINE';
    });
    const dispatchQueue = new Queue(DISPATCH_QUEUE, {
      connection: { host: 'localhost', port: 6379 },
    });
    const startJob = await dispatchQueue.getJob(`dispatch-start-${orderId}`);
    expect(startJob?.id).toBe(`dispatch-start-${orderId}`);
    expect(startJob?.opts.attempts).toBe(5);
    await dispatchQueue.close();
    await pool.query(
      `UPDATE outbox_events
       SET status = 'PENDING', available_at = NOW(), locked_at = NULL, processed_at = NULL
       WHERE id = $1`,
      [outboxId],
    );
    await waitFor(async () => {
      const result = await pool.query<{ status: string }>(
        'SELECT status FROM outbox_events WHERE id = $1',
        [outboxId],
      );
      return result.rows[0]?.status === 'PROCESSED';
    });
    const counts = await pool.query<{ runs: number; histories: number; audits: number }>(
      `
      SELECT
        (SELECT COUNT(*)::int FROM dispatch_runs WHERE order_id = $1) AS runs,
        (SELECT COUNT(*)::int FROM order_status_history
          WHERE order_id = $1 AND new_status = 'SEARCHING_FOR_RUNNER') AS histories,
        (SELECT COUNT(*)::int FROM audit_logs
          WHERE entity_type = 'DispatchRun' AND action = 'dispatch.manual_review') AS audits
      `,
      [orderId],
    );
    expect(counts.rows[0]).toEqual({ runs: 1, histories: 1, audits: 1 });
    const order = await pool.query<{ status: string; payment_status: string }>(
      'SELECT status, payment_status FROM orders WHERE id = $1',
      [orderId],
    );
    expect(order.rows[0]).toEqual({
      status: 'SEARCHING_FOR_RUNNER',
      payment_status: 'PAID',
    });
  });
});
