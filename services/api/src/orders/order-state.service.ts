import { ConflictException, Injectable } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client';
import type { OrderStatus, StopStatus } from '../generated/prisma/enums';

const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  DRAFT: ['QUOTED', 'CANCELLED'],
  QUOTED: ['AWAITING_PAYMENT', 'EXPIRED', 'CANCELLED'],
  AWAITING_PAYMENT: ['PAYMENT_CONFIRMED', 'CANCELLED', 'EXPIRED'],
  PAYMENT_CONFIRMED: ['SEARCHING_FOR_RUNNER', 'FAILED', 'REFUND_PENDING'],
  SEARCHING_FOR_RUNNER: ['ASSIGNED', 'CANCELLED', 'FAILED'],
  ASSIGNED: ['IN_PROGRESS', 'CANCELLED', 'FAILED'],
  IN_PROGRESS: ['OUT_FOR_DELIVERY', 'FAILED', 'DISPUTED'],
  COMPLETED: [],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED', 'DISPUTED'],
  DELIVERED: ['SETTLED', 'DISPUTED', 'REFUND_PENDING'],
  SETTLED: ['DISPUTED', 'REFUND_PENDING'],
  EXPIRED: [],
  CANCELLED: [],
  FAILED: ['REFUND_PENDING'],
  DISPUTED: ['REFUND_PENDING', 'SETTLED'],
  REFUND_PENDING: ['PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED'],
  PARTIALLY_REFUNDED: ['REFUNDED', 'SETTLED'],
  REFUNDED: [],
};

const STOP_TRANSITIONS: Record<StopStatus, readonly StopStatus[]> = {
  PENDING: ['RUNNER_HEADING_TO_STOP', 'SKIPPED', 'FAILED'],
  RUNNER_HEADING_TO_STOP: ['ARRIVED', 'FAILED'],
  ARRIVED: ['WAITING', 'PURCHASING', 'READY_FOR_PICKUP', 'PICKED_UP', 'FAILED'],
  WAITING: ['PURCHASING', 'READY_FOR_PICKUP', 'PICKED_UP', 'FAILED'],
  PURCHASING: ['READY_FOR_PICKUP', 'PICKED_UP', 'FAILED'],
  READY_FOR_PICKUP: ['PICKED_UP', 'FAILED'],
  PICKED_UP: ['COMPLETED', 'FAILED'],
  COMPLETED: [],
  SKIPPED: [],
  FAILED: [],
};

@Injectable()
export class OrderStateService {
  public async transition(
    tx: Prisma.TransactionClient,
    orderId: string,
    from: OrderStatus,
    to: OrderStatus,
    actorUserId: string | null,
    reason?: string,
  ): Promise<void> {
    if (!ORDER_TRANSITIONS[from].includes(to)) {
      throw new ConflictException(`Order cannot transition from ${from} to ${to}`);
    }
    const changed = await tx.order.updateMany({
      where: { id: orderId, status: from },
      data: {
        status: to,
        ...(to === 'AWAITING_PAYMENT' ? { confirmedAt: new Date(), paymentStatus: 'PENDING' } : {}),
        ...(to === 'CANCELLED' ? { cancellationReason: reason } : {}),
      },
    });
    if (changed.count !== 1) throw new ConflictException('Order state changed concurrently');
    await tx.orderStatusHistory.create({
      data: { orderId, previousStatus: from, newStatus: to, actorUserId, reason },
    });
  }

  public assertStopTransition(from: StopStatus, to: StopStatus): void {
    if (!STOP_TRANSITIONS[from].includes(to)) {
      throw new ConflictException(`Stop cannot transition from ${from} to ${to}`);
    }
  }
}
