import { Global, Module } from '@nestjs/common';

import { OperationalRedisService } from './operational-redis.service';

@Global()
@Module({
  providers: [OperationalRedisService],
  exports: [OperationalRedisService],
})
export class OperationsModule {}
