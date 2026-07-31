import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';

import { environmentSchema } from './config/environment';
import { WorkerRuntimeService } from './worker-runtime.service';
import { WorkerDatabaseService } from './worker-database.service';
import { OutboxPublisherService } from './outbox-publisher.service';
import { DispatchProcessorService } from './dispatch-processor.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      cache: true,
      envFilePath: ['../../.env', '.env'],
      isGlobal: true,
      validationSchema: environmentSchema,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          level: config.get<string>('LOG_LEVEL', 'info'),
        },
      }),
    }),
  ],
  providers: [
    WorkerDatabaseService,
    OutboxPublisherService,
    DispatchProcessorService,
    WorkerRuntimeService,
  ],
})
export class WorkerModule {}
