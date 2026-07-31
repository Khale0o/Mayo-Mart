import { NotFoundException } from '@nestjs/common';

import type { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { AdminDispatchService } from '../dispatch/admin-dispatch.service';
import { OrdersService } from './orders.service';

describe('completed execution read models', () => {
  const startedAt = new Date('2026-07-31T12:00:00.000Z');
  const arrivedAt = new Date('2026-07-31T12:05:00.000Z');
  const completedAt = new Date('2026-07-31T12:10:00.000Z');

  const completedOrder = {
    id: 'order-1',
    customerUserId: 'customer-1',
    customerId: 'profile-1',
    runnerId: 'runner-1',
    savedDeliveryAddressId: null,
    deliveryFormattedAddress: 'Customer delivery',
    deliveryLatitude: new Prisma.Decimal(31.2),
    deliveryLongitude: new Prisma.Decimal(31.2),
    status: 'COMPLETED' as const,
    paymentStatus: 'PAID' as const,
    currency: 'EGP',
    quotedTotal: new Prisma.Decimal(85),
    finalTotal: null,
    cancellationReason: null,
    createdAt: startedAt,
    updatedAt: completedAt,
    confirmedAt: startedAt,
    executionStartedAt: startedAt,
    completedAt,
    deliveredAt: null,
    stops: [
      {
        id: 'stop-1',
        orderId: 'order-1',
        sequence: 1,
        taskType: 'DOCUMENT' as const,
        title: 'First',
        formattedAddress: 'First stop',
        latitude: new Prisma.Decimal(31.1),
        longitude: new Prisma.Decimal(31.1),
        customerInstructions: null,
        estimatedPurchaseAmount: null,
        actualPurchaseAmount: null,
        status: 'COMPLETED' as const,
        arrivedAt,
        waitingStartedAt: null,
        completedAt,
        createdAt: startedAt,
        updatedAt: completedAt,
        items: [],
      },
    ],
    quotes: [],
    statusHistory: [
      {
        id: 'history-1',
        orderId: 'order-1',
        previousStatus: 'IN_PROGRESS' as const,
        newStatus: 'COMPLETED' as const,
        actorUserId: 'runner-user',
        reason: null,
        metadata: null,
        createdAt: completedAt,
      },
    ],
    assignments: [
      {
        status: 'RELEASED' as const,
        assignedAt: startedAt,
        releasedAt: completedAt,
      },
    ],
  };

  it('lets the Customer owner read ordered final execution progress', async () => {
    const prisma = {
      order: {
        findFirst: jest.fn((args: { where: { customerUserId: string } }) =>
          Promise.resolve(
            args.where.customerUserId === completedOrder.customerUserId ? completedOrder : null,
          ),
        ),
      },
    } as unknown as PrismaService;
    const service = new OrdersService(
      prisma,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
    );

    const response = await service.get('customer-1', 'order-1');

    expect(response).toMatchObject({
      status: 'COMPLETED',
      executionStartedAt: startedAt,
      completedAt,
      progress: 'COMPLETED',
      nextDisplayState: 'COMPLETED',
      assignment: { status: 'RELEASED', releasedAt: completedAt },
    });
    expect(response.stops).toEqual([
      expect.objectContaining({
        id: 'stop-1',
        sequence: 1,
        status: 'COMPLETED',
        arrivedAt,
        completedAt,
      }),
    ]);
  });

  it('keeps Customer execution reads ownership-hidden', async () => {
    const prisma = {
      order: { findFirst: jest.fn(() => Promise.resolve(null)) },
    } as unknown as PrismaService;
    const service = new OrdersService(
      prisma,
      null as never,
      null as never,
      null as never,
      null as never,
      null as never,
    );

    await expect(service.get('another-customer', 'order-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('exposes execution, released assignment, and runner state to Admin detail', async () => {
    const run = {
      id: 'run-1',
      orderId: 'order-1',
      status: 'ASSIGNED',
      currentRound: 1,
      nextAttemptAt: null,
      failureCode: null,
      order: {
        status: 'COMPLETED',
        executionStartedAt: startedAt,
        completedAt,
        stops: [
          {
            id: 'stop-1',
            sequence: 1,
            status: 'COMPLETED',
            arrivedAt,
            completedAt,
          },
        ],
        runner: {
          id: 'runner-1',
          fullName: 'Runner',
          availabilityStatus: 'ONLINE',
        },
      },
      offers: [],
      assignments: [
        {
          id: 'assignment-1',
          runnerId: 'runner-1',
          assignmentSource: 'AUTOMATIC',
          status: 'RELEASED',
          assignedAt: startedAt,
          releasedAt: completedAt,
          releaseReason: 'ORDER_COMPLETED',
          runner: {
            id: 'runner-1',
            fullName: 'Runner',
            availabilityStatus: 'ONLINE',
          },
        },
      ],
    };
    const prisma = {
      dispatchRun: { findFirst: jest.fn(() => Promise.resolve(run)) },
    } as unknown as PrismaService;
    const service = new AdminDispatchService(prisma, null as never, null as never);

    await expect(service.detail('order-1')).resolves.toMatchObject({
      operationalState: 'COMPLETED',
      order: { status: 'COMPLETED', completedAt },
      assignments: [{ status: 'RELEASED', releaseReason: 'ORDER_COMPLETED' }],
    });
  });
});
