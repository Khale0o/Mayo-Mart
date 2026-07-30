import { ServiceUnavailableException } from '@nestjs/common';

import { HealthController } from './health.controller';
import { InfrastructureService, ReadinessResult } from './infrastructure.service';

describe('HealthController', () => {
  const ready: ReadinessResult = {
    status: 'ready',
    checks: { postgres: 'up', redis: 'up' },
  };

  it('reports liveness without checking dependencies', () => {
    const verify = jest.fn();
    const infrastructure = { verify } as unknown as InfrastructureService;
    const controller = new HealthController(infrastructure);

    expect(controller.live()).toEqual({ status: 'ok' });
    expect(verify).not.toHaveBeenCalled();
  });

  it('reports readiness when infrastructure checks pass', async () => {
    const infrastructure = {
      verify: jest.fn().mockResolvedValue(ready),
    } as unknown as InfrastructureService;
    const controller = new HealthController(infrastructure);

    await expect(controller.ready()).resolves.toEqual(ready);
  });

  it('does not expose dependency errors', async () => {
    const infrastructure = {
      verify: jest.fn().mockRejectedValue(new Error('connection details')),
    } as unknown as InfrastructureService;
    const controller = new HealthController(infrastructure);

    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
