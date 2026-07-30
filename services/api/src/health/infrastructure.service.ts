import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { createClient, RedisClientType } from 'redis';

export interface ReadinessResult {
  status: 'ready';
  checks: {
    postgres: 'up';
    redis: 'up';
  };
}

@Injectable()
export class InfrastructureService implements OnApplicationShutdown {
  private readonly postgres: Pool;
  private readonly redis: RedisClientType;

  public constructor(config: ConfigService) {
    this.postgres = new Pool({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
      max: 2,
      connectionTimeoutMillis: 2000,
    });
    this.redis = createClient({
      url: config.getOrThrow<string>('REDIS_URL'),
      socket: { connectTimeout: 2000, reconnectStrategy: false },
    });
  }

  public async verify(): Promise<ReadinessResult> {
    await this.postgres.query('SELECT 1');
    if (!this.redis.isOpen) {
      await this.redis.connect();
    }
    await this.redis.ping();

    return {
      status: 'ready',
      checks: {
        postgres: 'up',
        redis: 'up',
      },
    };
  }

  public async onApplicationShutdown(): Promise<void> {
    await this.postgres.end();
    if (this.redis.isOpen) {
      await this.redis.quit();
    }
  }
}
