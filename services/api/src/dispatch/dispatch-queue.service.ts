import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

export const DISPATCH_QUEUE = 'city-runner-dispatch';

function redisConnection(urlValue: string): {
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
export class DispatchQueueService implements OnApplicationShutdown {
  private readonly queue: Queue;

  public constructor(config: ConfigService) {
    this.queue = new Queue(DISPATCH_QUEUE, {
      connection: redisConnection(config.getOrThrow<string>('REDIS_URL')),
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 1000,
        removeOnFail: 1000,
      },
    });
  }

  public async enqueueStart(orderId: string, discriminator = orderId): Promise<void> {
    await this.queue.add(
      'dispatch-start',
      { orderId },
      { jobId: `dispatch-start-${discriminator}` },
    );
  }

  public async enqueueEvaluation(dispatchRunId: string, round: number, delayMs = 0): Promise<void> {
    await this.queue.add(
      'dispatch-evaluate',
      { dispatchRunId, round },
      {
        jobId: `dispatch-evaluate-${dispatchRunId}-${round}`,
        delay: delayMs,
      },
    );
  }

  public async onApplicationShutdown(): Promise<void> {
    await this.queue.close();
  }
}
