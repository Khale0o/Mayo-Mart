import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';

import { InfrastructureService, ReadinessResult } from './infrastructure.service';

interface LivenessResult {
  status: 'ok';
}

@Controller('health')
export class HealthController {
  public constructor(private readonly infrastructure: InfrastructureService) {}

  @Get('live')
  public live(): LivenessResult {
    return { status: 'ok' };
  }

  @Get('ready')
  public async ready(): Promise<ReadinessResult> {
    try {
      return await this.infrastructure.verify();
    } catch {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        message: 'Required infrastructure is unavailable',
      });
    }
  }
}
