import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type RedisClientType } from 'redis';

export interface RunnerPresence {
  runnerId: string;
  latitude: number;
  longitude: number;
  serviceZoneId: string;
  locationTimestampMs: number;
  heartbeatTimestampMs: number;
  accuracy?: number;
  generation: number;
}

@Injectable()
export class OperationalRedisService implements OnModuleInit, OnApplicationShutdown {
  private readonly client: RedisClientType;
  private readonly ttlSeconds: number;

  public constructor(config: ConfigService) {
    this.client = createClient({
      url: config.getOrThrow<string>('REDIS_URL'),
      socket: { connectTimeout: 2000, reconnectStrategy: false },
    });
    this.ttlSeconds = config.get<number>('RUNNER_PRESENCE_TTL_SECONDS', 90);
  }

  public async onModuleInit(): Promise<void> {
    if (!this.client.isOpen) await this.client.connect();
  }

  public async onApplicationShutdown(): Promise<void> {
    if (this.client.isOpen) await this.client.quit();
  }

  public async setOnline(
    input: Omit<RunnerPresence, 'generation' | 'heartbeatTimestampMs'>,
  ): Promise<RunnerPresence> {
    const generation = await this.client.incr(this.generationKey(input.runnerId));
    const presence: RunnerPresence = {
      ...input,
      generation,
      heartbeatTimestampMs: Date.now(),
    };
    await this.client.set(this.key(input.runnerId), JSON.stringify(presence), {
      expiration: { type: 'EX', value: this.ttlSeconds },
    });
    return presence;
  }

  public async heartbeat(
    input: Omit<RunnerPresence, 'generation' | 'heartbeatTimestampMs'>,
  ): Promise<RunnerPresence | null> {
    const existing = await this.getPresence(input.runnerId);
    if (!existing) return null;
    const presence: RunnerPresence = {
      ...input,
      generation: existing.generation,
      heartbeatTimestampMs: Date.now(),
    };
    const result = await this.client.eval(
      `
      local current = redis.call('GET', KEYS[1])
      if not current then return -1 end
      local decoded = cjson.decode(current)
      if tonumber(ARGV[1]) < tonumber(decoded.locationTimestampMs) then return 0 end
      redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
      return 1
      `,
      {
        keys: [this.key(input.runnerId)],
        arguments: [
          String(input.locationTimestampMs),
          JSON.stringify(presence),
          String(this.ttlSeconds),
        ],
      },
    );
    return result === 1 ? presence : result === 0 ? existing : null;
  }

  public async getPresence(runnerId: string): Promise<RunnerPresence | null> {
    const value = await this.client.get(this.key(runnerId));
    if (!value) return null;
    try {
      return JSON.parse(value) as RunnerPresence;
    } catch {
      await this.client.del(this.key(runnerId));
      return null;
    }
  }

  public async ttl(runnerId: string): Promise<number> {
    return this.client.ttl(this.key(runnerId));
  }

  public async remove(runnerId: string): Promise<void> {
    await this.client.del(this.key(runnerId));
  }

  private key(runnerId: string): string {
    return `runner:presence:${runnerId}`;
  }

  private generationKey(runnerId: string): string {
    return `runner:presence:generation:${runnerId}`;
  }
}
