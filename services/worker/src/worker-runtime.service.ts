import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';

@Injectable()
export class WorkerRuntimeService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(WorkerRuntimeService.name);
  private readonly redis: RedisClientType;

  public constructor(config: ConfigService) {
    this.redis = createClient({
      url: config.getOrThrow<string>('REDIS_URL'),
      socket: { connectTimeout: 2000, reconnectStrategy: false },
    });
  }

  public async onModuleInit(): Promise<void> {
    await this.redis.connect();
    await this.redis.ping();
    this.logger.log('Worker startup verification passed; Redis is reachable');
  }

  public async onApplicationShutdown(): Promise<void> {
    if (this.redis.isOpen) {
      await this.redis.quit();
    }
  }
}
