import { Injectable } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client';

@Injectable()
export class OutboxService {
  public async write(
    tx: Prisma.TransactionClient,
    input: {
      eventType: string;
      aggregateType: string;
      aggregateId: string;
      deduplicationKey: string;
      payload?: Prisma.InputJsonValue;
    },
  ): Promise<void> {
    await tx.outboxEvent.create({
      data: {
        eventType: input.eventType,
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        deduplicationKey: input.deduplicationKey,
        payload: input.payload,
      },
    });
  }
}
