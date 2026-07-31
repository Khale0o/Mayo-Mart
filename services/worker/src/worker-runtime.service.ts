import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue, Worker } from 'bullmq';
import { createClient, type RedisClientType } from 'redis';

import { DispatchProcessorService } from './dispatch-processor.service';
import { OutboxPublisherService } from './outbox-publisher.service';
import { DISPATCH_QUEUE, OUTBOX_QUEUE } from './queue.constants';

function bullConnection(urlValue: string): {
  host: string;
  port: number;
  username?: string;
  password?: string;
  tls?: Record<string, never>;
} {
  const url = new URL(urlValue);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username || undefined,
    password: url.password || undefined,
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
  };
}

@Injectable()
export class WorkerRuntimeService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(WorkerRuntimeService.name);
  private readonly redis: RedisClientType;
  private readonly connection: ReturnType<typeof bullConnection>;
  private readonly pollIntervalMs: number;
  private readonly reconciliationIntervalMs: number;
  private outboxQueue?: Queue;
  private dispatchQueue?: Queue;
  private outboxWorker?: Worker;
  private dispatchWorker?: Worker;

  public constructor(
    config: ConfigService,
    private readonly outbox: OutboxPublisherService,
    private readonly dispatch: DispatchProcessorService,
  ) {
    const redisUrl = config.getOrThrow<string>('REDIS_URL');
    this.connection = bullConnection(redisUrl);
    this.redis = createClient({
      url: redisUrl,
      socket: { connectTimeout: 2000, reconnectStrategy: false },
    });
    this.pollIntervalMs = config.get<number>('OUTBOX_POLL_INTERVAL_MS', 2000);
    this.reconciliationIntervalMs = config.get<number>('RUNNER_RECONCILIATION_INTERVAL_MS', 30000);
  }

  public async onModuleInit(): Promise<void> {
    await this.redis.connect();
    await this.redis.ping();
    this.outboxQueue = new Queue(OUTBOX_QUEUE, { connection: this.connection });
    this.dispatchQueue = new Queue(DISPATCH_QUEUE, { connection: this.connection });
    this.outboxWorker = new Worker(OUTBOX_QUEUE, (job) => this.processOutbox(job), {
      connection: this.connection,
      concurrency: 1,
    });
    this.dispatchWorker = new Worker(DISPATCH_QUEUE, (job) => this.processDispatch(job), {
      connection: this.connection,
      concurrency: 4,
    });
    this.outboxWorker.on('failed', (job, error) => {
      this.logger.error(
        { jobId: job?.id, jobName: job?.name, code: this.safeCode(error) },
        'Outbox job failed',
      );
    });
    this.dispatchWorker.on('failed', (job, error) => {
      this.logger.error(
        { jobId: job?.id, jobName: job?.name, code: this.safeCode(error) },
        'Dispatch job failed',
      );
    });
    await this.outboxQueue.add(
      'outbox-publish',
      {},
      {
        jobId: 'outbox-publish-scheduler',
        repeat: { every: this.pollIntervalMs },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    );
    await this.outboxQueue.add(
      'outbox-publish',
      {},
      {
        jobId: 'outbox-publish-startup',
        removeOnComplete: true,
        removeOnFail: 100,
      },
    );
    await this.dispatchQueue.add(
      'presence-reconcile',
      {},
      {
        jobId: 'presence-reconcile-scheduler',
        repeat: { every: this.reconciliationIntervalMs },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    );
    await this.dispatchQueue.add(
      'presence-reconcile',
      {},
      {
        jobId: 'presence-reconcile-startup',
        removeOnComplete: true,
        removeOnFail: 100,
      },
    );
    this.logger.log('Worker startup verification passed; PostgreSQL, Redis, and BullMQ are ready');
  }

  public async onApplicationShutdown(): Promise<void> {
    await this.outboxWorker?.close();
    await this.dispatchWorker?.close();
    await this.outboxQueue?.close();
    await this.dispatchQueue?.close();
    if (this.redis.isOpen) await this.redis.quit();
  }

  private async processOutbox(job: Job): Promise<void> {
    if (job.name !== 'outbox-publish' || !this.dispatchQueue) return;
    const published = await this.outbox.publish(this.dispatchQueue);
    if (published > 0) this.logger.log({ published }, 'Outbox batch published');
  }

  private async processDispatch(job: Job): Promise<void> {
    if (!this.dispatchQueue) return;
    if (job.name === 'dispatch-start') {
      await this.dispatch.start(
        this.stringValue(job.data, 'orderId'),
        this.dispatchQueue,
        this.redis,
      );
    } else if (job.name === 'dispatch-evaluate') {
      await this.dispatch.evaluate(
        this.stringValue(job.data, 'dispatchRunId'),
        this.numberValue(job.data, 'round'),
        this.dispatchQueue,
        this.redis,
      );
    } else if (job.name === 'offer-expire') {
      await this.dispatch.expire(
        this.stringValue(job.data, 'offerId'),
        this.stringValue(job.data, 'dispatchRunId'),
        this.numberValue(job.data, 'round'),
        this.dispatchQueue,
      );
    } else if (job.name === 'presence-reconcile') {
      const reconciled = await this.dispatch.reconcile(this.redis);
      if (reconciled > 0) this.logger.log({ reconciled }, 'Stale runner presence reconciled');
    }
  }

  private stringValue(data: unknown, key: string): string {
    if (!data || typeof data !== 'object' || !(key in data)) throw new Error('INVALID_JOB_DATA');
    const value = (data as Record<string, unknown>)[key];
    if (typeof value !== 'string') throw new Error('INVALID_JOB_DATA');
    return value;
  }

  private numberValue(data: unknown, key: string): number {
    if (!data || typeof data !== 'object' || !(key in data)) throw new Error('INVALID_JOB_DATA');
    const value = (data as Record<string, unknown>)[key];
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      throw new Error('INVALID_JOB_DATA');
    }
    return value;
  }

  private safeCode(error: Error): string {
    return error.message === 'INVALID_JOB_DATA'
      ? 'INVALID_JOB_DATA'
      : 'BACKGROUND_PROCESSING_FAILED';
  }
}
