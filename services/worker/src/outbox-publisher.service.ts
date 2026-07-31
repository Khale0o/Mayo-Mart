import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

import { WorkerDatabaseService } from './worker-database.service';

interface OutboxRow {
  id: string;
  event_type: string;
  aggregate_id: string;
  attempts: number;
}

@Injectable()
export class OutboxPublisherService {
  private readonly logger = new Logger(OutboxPublisherService.name);
  private readonly staleSeconds: number;
  private readonly maxAttempts: number;

  public constructor(
    private readonly database: WorkerDatabaseService,
    private readonly config: ConfigService,
  ) {
    this.staleSeconds = config.get<number>('OUTBOX_STALE_LOCK_SECONDS', 60);
    this.maxAttempts = config.get<number>('OUTBOX_MAX_ATTEMPTS', 8);
  }

  public async publish(queue: Queue): Promise<number> {
    const rows = await this.database.transaction(async (client) => {
      await client.query(
        `
        UPDATE outbox_events
        SET status = 'PENDING', locked_at = NULL, available_at = NOW()
        WHERE status = 'PROCESSING'
          AND locked_at < NOW() - ($1::text || ' seconds')::interval
        `,
        [this.staleSeconds],
      );
      const selected = await client.query<OutboxRow>(
        `
        SELECT id, event_type, aggregate_id, attempts
        FROM outbox_events
        WHERE status = 'PENDING' AND available_at <= NOW()
        ORDER BY created_at, id
        FOR UPDATE SKIP LOCKED
        LIMIT 20
        `,
      );
      if (selected.rows.length > 0) {
        await client.query(
          `
          UPDATE outbox_events
          SET status = 'PROCESSING', locked_at = NOW(), attempts = attempts + 1
          WHERE id = ANY($1::uuid[])
          `,
          [selected.rows.map((row) => row.id)],
        );
      }
      return selected.rows;
    });

    for (const row of rows) {
      try {
        if (row.event_type !== 'ORDER_PAYMENT_CONFIRMED') {
          throw new Error('UNSUPPORTED_OUTBOX_EVENT');
        }
        await queue.add(
          'dispatch-start',
          { orderId: row.aggregate_id },
          {
            jobId: `dispatch-start-${row.aggregate_id}`,
            attempts: 5,
            backoff: { type: 'exponential', delay: 1000 },
            removeOnComplete: 1000,
            removeOnFail: 1000,
          },
        );
        await this.database.query(
          `
          UPDATE outbox_events
          SET status = 'PROCESSED', processed_at = NOW(), locked_at = NULL,
              last_error_code = NULL
          WHERE id = $1 AND status = 'PROCESSING'
          `,
          [row.id],
        );
      } catch (error) {
        const exhausted = row.attempts + 1 >= this.maxAttempts;
        await this.database.query(
          `
          UPDATE outbox_events
          SET status = $2::outbox_event_status,
              available_at = NOW() + (LEAST(attempts, 6) * INTERVAL '5 seconds'),
              locked_at = NULL,
              last_error_code = $3
          WHERE id = $1
          `,
          [row.id, exhausted ? 'FAILED' : 'PENDING', this.safeCode(error)],
        );
        this.logger.warn(
          { outboxEventId: row.id, code: this.safeCode(error) },
          'Outbox publication failed',
        );
      }
    }
    return rows.length;
  }

  private safeCode(error: unknown): string {
    return error instanceof Error && error.message === 'UNSUPPORTED_OUTBOX_EVENT'
      ? 'UNSUPPORTED_EVENT'
      : 'QUEUE_PUBLICATION_FAILED';
  }
}
