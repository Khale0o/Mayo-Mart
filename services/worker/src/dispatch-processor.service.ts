import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import type { RedisClientType } from 'redis';

import { WorkerDatabaseService } from './worker-database.service';

interface RunRow {
  id: string;
  order_id: string;
  status: string;
  current_round: number;
}

interface EligibleRunner {
  id: string;
  current_service_zone_id: string;
}

interface Presence {
  runnerId: string;
  latitude: number;
  longitude: number;
  serviceZoneId: string;
}

@Injectable()
export class DispatchProcessorService {
  private readonly logger = new Logger(DispatchProcessorService.name);
  private readonly initialRadius: number;
  private readonly radiusExpansion: number;
  private readonly offersPerRound: number;
  private readonly offerTtlSeconds: number;
  private readonly maxRounds: number;
  private readonly retryDelaySeconds: number;

  public constructor(
    private readonly database: WorkerDatabaseService,
    config: ConfigService,
  ) {
    this.initialRadius = config.get<number>('DISPATCH_INITIAL_RADIUS_METERS', 3000);
    this.radiusExpansion = config.get<number>('DISPATCH_RADIUS_EXPANSION_METERS', 2000);
    this.offersPerRound = config.get<number>('DISPATCH_OFFERS_PER_ROUND', 3);
    this.offerTtlSeconds = config.get<number>('DISPATCH_OFFER_TTL_SECONDS', 30);
    this.maxRounds = config.get<number>('DISPATCH_MAX_ROUNDS', 3);
    this.retryDelaySeconds = config.get<number>('DISPATCH_RETRY_DELAY_SECONDS', 15);
  }

  public async start(orderId: string, queue: Queue, redis: RedisClientType): Promise<void> {
    const run = await this.withSerializationRetry(() =>
      this.database.transaction(async (client) => {
        const orderResult = await client.query<{
          id: string;
          status: string;
          payment_status: string;
        }>('SELECT id, status, payment_status FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
        const order = orderResult.rows[0];
        if (!order || order.payment_status !== 'PAID') return null;
        const assigned = await client.query(
          `SELECT 1 FROM order_assignments WHERE order_id = $1 AND status = 'ACTIVE' LIMIT 1`,
          [orderId],
        );
        if (assigned.rowCount) return null;
        let runResult = await client.query<RunRow>(
          `
          SELECT id, order_id, status, current_round
          FROM dispatch_runs
          WHERE order_id = $1 AND status IN ('PENDING','SEARCHING','MANUAL_REVIEW')
          ORDER BY created_at DESC LIMIT 1 FOR UPDATE
          `,
          [orderId],
        );
        if (runResult.rows.length === 0) {
          runResult = await client.query<RunRow>(
            `
            INSERT INTO dispatch_runs (order_id, status, current_round, started_at, updated_at)
            VALUES ($1, 'PENDING', 0, NOW(), NOW())
            RETURNING id, order_id, status, current_round
            `,
            [orderId],
          );
        }
        const current = runResult.rows[0];
        if (!current || current.status === 'MANUAL_REVIEW') return null;
        if (order.status === 'PAYMENT_CONFIRMED') {
          const changed = await client.query(
            `UPDATE orders SET status = 'SEARCHING_FOR_RUNNER', updated_at = NOW()
             WHERE id = $1 AND status = 'PAYMENT_CONFIRMED'`,
            [orderId],
          );
          if (changed.rowCount === 1) {
            await client.query(
              `
              INSERT INTO order_status_history (order_id, previous_status, new_status)
              VALUES ($1, 'PAYMENT_CONFIRMED', 'SEARCHING_FOR_RUNNER')
              `,
              [orderId],
            );
          }
        } else if (order.status !== 'SEARCHING_FOR_RUNNER') {
          return null;
        }
        const updated = await client.query<RunRow>(
          `
          UPDATE dispatch_runs
          SET status = 'SEARCHING', started_at = COALESCE(started_at, NOW()), updated_at = NOW()
          WHERE id = $1
          RETURNING id, order_id, status, current_round
          `,
          [current.id],
        );
        return updated.rows[0] ?? null;
      }),
    );
    if (run) await this.evaluate(run.id, 1, queue, redis);
  }

  public async evaluate(
    dispatchRunId: string,
    round: number,
    queue: Queue,
    redis: RedisClientType,
  ): Promise<void> {
    const runResult = await this.database.query<RunRow>(
      `SELECT id, order_id, status, current_round FROM dispatch_runs WHERE id = $1`,
      [dispatchRunId],
    );
    const run = runResult.rows[0];
    if (!run || run.status !== 'SEARCHING' || run.current_round >= round) return;
    const assigned = await this.database.query(
      `SELECT 1 FROM order_assignments WHERE order_id = $1 AND status = 'ACTIVE' LIMIT 1`,
      [run.order_id],
    );
    if (assigned.rowCount) return;
    if (round > this.maxRounds) {
      await this.manualReview(run);
      return;
    }

    const radius = this.initialRadius + (round - 1) * this.radiusExpansion;
    const candidates = await this.candidates(run, radius, redis);
    if (candidates.length === 0) {
      this.logger.log(
        { dispatchRunId: run.id, round, maxRounds: this.maxRounds },
        'Dispatch round found no eligible candidates',
      );
      await this.database.query(
        `
        UPDATE dispatch_runs SET current_round = $2, next_attempt_at = NOW() + ($3::text || ' seconds')::interval,
          updated_at = NOW()
        WHERE id = $1 AND status = 'SEARCHING' AND current_round < $2
        `,
        [run.id, round, this.retryDelaySeconds],
      );
      if (round >= this.maxRounds) await this.manualReview(run);
      else await this.enqueueEvaluation(queue, run.id, round + 1, this.retryDelaySeconds * 1000);
      return;
    }

    const offers = await this.withSerializationRetry(() =>
      this.database.transaction(async (client) => {
        const locked = await client.query<RunRow>(
          `SELECT id, order_id, status, current_round FROM dispatch_runs WHERE id = $1 FOR UPDATE`,
          [run.id],
        );
        if (
          !locked.rows[0] ||
          locked.rows[0].status !== 'SEARCHING' ||
          locked.rows[0].current_round >= round
        ) {
          return [] as { id: string }[];
        }
        await client.query(
          `UPDATE dispatch_runs SET current_round = $2, next_attempt_at = NULL, updated_at = NOW() WHERE id = $1`,
          [run.id, round],
        );
        const created: { id: string }[] = [];
        for (const candidate of candidates.slice(0, this.offersPerRound)) {
          const result = await client.query<{ id: string }>(
            `
            INSERT INTO dispatch_offers (
              dispatch_run_id, order_id, runner_id, round, status,
              distance_estimate_meters, metric_source, expires_at, updated_at
            )
            VALUES ($1, $2, $3, $4, 'OFFERED', $5, 'DISPATCH_POSTGIS_ESTIMATE',
              NOW() + ($6::text || ' seconds')::interval, NOW())
            ON CONFLICT (dispatch_run_id, runner_id, round) DO NOTHING
            RETURNING id
            `,
            [
              run.id,
              run.order_id,
              candidate.runnerId,
              round,
              candidate.distance,
              this.offerTtlSeconds,
            ],
          );
          if (result.rows[0]) created.push(result.rows[0]);
        }
        return created;
      }),
    );
    for (const offer of offers) {
      await queue.add(
        'offer-expire',
        { offerId: offer.id, dispatchRunId: run.id, round },
        {
          jobId: `offer-expire-${offer.id}`,
          delay: this.offerTtlSeconds * 1000,
          attempts: 4,
          backoff: { type: 'exponential', delay: 1000 },
        },
      );
    }
  }

  public async expire(
    offerId: string,
    dispatchRunId: string,
    round: number,
    queue: Queue,
  ): Promise<void> {
    const result = await this.database.query(
      `
      UPDATE dispatch_offers
      SET status = 'EXPIRED', responded_at = NOW(), updated_at = NOW()
      WHERE id = $1 AND status = 'OFFERED' AND expires_at <= NOW()
      `,
      [offerId],
    );
    if (!result.rowCount) return;
    const remaining = await this.database.query(
      `
      SELECT 1 FROM dispatch_offers
      WHERE dispatch_run_id = $1 AND round = $2 AND status = 'OFFERED' AND expires_at > NOW()
      LIMIT 1
      `,
      [dispatchRunId, round],
    );
    if (!remaining.rowCount) {
      await this.enqueueEvaluation(queue, dispatchRunId, round + 1, 0);
    }
  }

  public async reconcile(redis: RedisClientType): Promise<number> {
    const online = await this.database.query<{ id: string }>(
      `SELECT id FROM runner_profiles WHERE availability_status = 'ONLINE'`,
    );
    const stale: string[] = [];
    for (const runner of online.rows) {
      if (!(await redis.exists(`runner:presence:${runner.id}`))) stale.push(runner.id);
    }
    if (stale.length === 0) return 0;
    const result = await this.database.query(
      `
      UPDATE runner_profiles SET availability_status = 'OFFLINE',
        current_service_zone_id = NULL, updated_at = NOW()
      WHERE id = ANY($1::uuid[]) AND availability_status = 'ONLINE'
      `,
      [stale],
    );
    return result.rowCount ?? 0;
  }

  private async candidates(
    run: RunRow,
    radius: number,
    redis: RedisClientType,
  ): Promise<{ runnerId: string; distance: number }[]> {
    const zoneResult = await this.database.query<{
      zone_id: string;
      latitude: string;
      longitude: string;
    }>(
      `
      SELECT z.id AS zone_id, s.latitude::text, s.longitude::text
      FROM order_stops s
      JOIN service_zones z ON z.status = 'ACTIVE' AND ST_Covers(z.boundary, s.location)
      WHERE s.order_id = $1
      ORDER BY s.sequence, z.id
      LIMIT 1
      `,
      [run.order_id],
    );
    const target = zoneResult.rows[0];
    if (!target) return [];
    const eligible = await this.database.query<EligibleRunner>(
      `
      SELECT rp.id, rp.current_service_zone_id
      FROM runner_profiles rp
      JOIN users u ON u.id = rp.user_id
      WHERE u.status = 'ACTIVE' AND u.role = 'RUNNER'
        AND rp.approval_status = 'APPROVED' AND rp.availability_status = 'ONLINE'
        AND rp.current_service_zone_id = $2
        AND EXISTS (SELECT 1 FROM vehicles v WHERE v.runner_id = rp.id AND v.status = 'ACTIVE')
        AND NOT EXISTS (SELECT 1 FROM order_assignments a WHERE a.runner_id = rp.id AND a.status = 'ACTIVE')
        AND NOT EXISTS (SELECT 1 FROM dispatch_offers o WHERE o.dispatch_run_id = $1 AND o.runner_id = rp.id)
      ORDER BY rp.id
      `,
      [run.id, target.zone_id],
    );
    const candidates: { runnerId: string; distance: number }[] = [];
    for (const runner of eligible.rows) {
      const raw = await redis.get(`runner:presence:${runner.id}`);
      if (!raw) continue;
      let presence: Presence;
      try {
        presence = JSON.parse(raw) as Presence;
      } catch {
        continue;
      }
      if (presence.serviceZoneId !== target.zone_id) continue;
      const distanceResult = await this.database.query<{ distance: number }>(
        `
        SELECT ROUND(ST_Distance(
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
          ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography
        ))::integer AS distance
        `,
        [presence.longitude, presence.latitude, Number(target.longitude), Number(target.latitude)],
      );
      const distance = distanceResult.rows[0]?.distance;
      if (distance !== undefined && distance <= radius) {
        candidates.push({ runnerId: runner.id, distance });
      }
    }
    return candidates.sort(
      (a, b) => a.distance - b.distance || a.runnerId.localeCompare(b.runnerId),
    );
  }

  private async manualReview(run: RunRow): Promise<void> {
    await this.database.transaction(async (client) => {
      const changed = await client.query(
        `
        UPDATE dispatch_runs SET status = 'MANUAL_REVIEW', completed_at = NOW(),
          next_attempt_at = NULL, failure_code = 'MAX_ROUNDS_EXHAUSTED', updated_at = NOW()
        WHERE id = $1 AND status = 'SEARCHING'
        `,
        [run.id],
      );
      if (changed.rowCount === 1) {
        await client.query(
          `
          INSERT INTO audit_logs (action, entity_type, entity_id, after_data)
          VALUES ('dispatch.manual_review', 'DispatchRun', $1, jsonb_build_object('orderId', $2::text))
          `,
          [run.id, run.order_id],
        );
      }
    });
    this.logger.warn(
      { dispatchRunId: run.id, orderId: run.order_id },
      'Dispatch moved to manual review',
    );
  }

  private async enqueueEvaluation(
    queue: Queue,
    dispatchRunId: string,
    round: number,
    delay: number,
  ): Promise<void> {
    await queue.add(
      'dispatch-evaluate',
      { dispatchRunId, round },
      {
        jobId: `dispatch-evaluate-${dispatchRunId}-${round}`,
        delay,
        attempts: 4,
        backoff: { type: 'exponential', delay: 1000 },
      },
    );
  }

  private async withSerializationRetry<T>(work: () => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await work();
      } catch (error) {
        const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
        if (code !== '40001' || attempt === 2) throw error;
      }
    }
    throw new Error('SERIALIZATION_RETRY_EXHAUSTED');
  }
}
