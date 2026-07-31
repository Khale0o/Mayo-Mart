import { NotFoundException } from '@nestjs/common';

import type { PrismaService } from '../database/prisma.service';
import type { OrderStatus, StopStatus } from '../generated/prisma/enums';
import { ExecutionStateService } from '../orders/execution-state.service';
import { RunnerOffersService } from './runner-offers.service';

interface StoredStop {
  id: string;
  sequence: number;
  taskType: 'DOCUMENT';
  title: string;
  status: StopStatus;
  arrivedAt: Date | null;
  completedAt: Date | null;
}

interface StoredOrder {
  id: string;
  runnerId: string;
  status: OrderStatus;
  executionStartedAt: Date | null;
  completedAt: Date | null;
  stops: StoredStop[];
}

interface StoredAssignment {
  id: string;
  runnerId: string;
  runnerUserId: string;
  status: 'ACTIVE';
  assignedAt: Date;
  assignmentSource: 'AUTOMATIC';
  order: StoredOrder;
}

interface OrderHistoryInput {
  data: {
    orderId: string;
    previousStatus: OrderStatus;
    newStatus: OrderStatus;
    actorUserId: string;
  };
}

interface StopHistoryInput {
  data: {
    stopId: string;
    previousStatus: StopStatus;
    newStatus: StopStatus;
    actorUserId: string;
  };
}

describe('Runner delivery execution HTTP service boundary', () => {
  const runnerUserId = 'runner-user';
  let assignment: StoredAssignment;
  let orderHistory: OrderHistoryInput['data'][];
  let stopHistory: StopHistoryInput['data'][];
  let service: RunnerOffersService;

  beforeEach(() => {
    assignment = {
      id: 'assignment-1',
      runnerId: 'runner-1',
      runnerUserId,
      status: 'ACTIVE',
      assignedAt: new Date('2026-07-31T12:00:00.000Z'),
      assignmentSource: 'AUTOMATIC',
      order: {
        id: 'order-1',
        runnerId: 'runner-1',
        status: 'ASSIGNED',
        executionStartedAt: null,
        completedAt: null,
        stops: [
          {
            id: '10000000-0000-4000-8000-000000000001',
            sequence: 1,
            taskType: 'DOCUMENT',
            title: 'First stop',
            status: 'PENDING',
            arrivedAt: null,
            completedAt: null,
          },
          {
            id: '10000000-0000-4000-8000-000000000002',
            sequence: 2,
            taskType: 'DOCUMENT',
            title: 'Second stop',
            status: 'PENDING',
            arrivedAt: null,
            completedAt: null,
          },
        ],
      },
    };
    orderHistory = [];
    stopHistory = [];

    const activeAssignment = (userId?: string): StoredAssignment | null =>
      !userId || userId === assignment.runnerUserId ? assignment : null;
    const tx = {
      orderAssignment: {
        findFirst: jest.fn(
          (args: {
            where: {
              id?: string;
              runnerId?: string;
              runner?: { userId: string };
              status: string;
            };
          }) => {
            if (args.where.status !== 'ACTIVE') return Promise.resolve(null);
            if (args.where.id && args.where.id !== assignment.id) return Promise.resolve(null);
            if (args.where.runnerId && args.where.runnerId !== assignment.runnerId)
              return Promise.resolve(null);
            return Promise.resolve(activeAssignment(args.where.runner?.userId));
          },
        ),
      },
      order: {
        updateMany: jest.fn(
          (args: {
            where: { id: string; runnerId: string; status: OrderStatus };
            data: {
              status: OrderStatus;
              executionStartedAt?: Date;
              completedAt?: Date;
            };
          }) => {
            if (
              args.where.id !== assignment.order.id ||
              args.where.runnerId !== assignment.runnerId ||
              args.where.status !== assignment.order.status
            ) {
              return Promise.resolve({ count: 0 });
            }
            assignment.order.status = args.data.status;
            if (args.data.executionStartedAt)
              assignment.order.executionStartedAt = args.data.executionStartedAt;
            if (args.data.completedAt) assignment.order.completedAt = args.data.completedAt;
            return Promise.resolve({ count: 1 });
          },
        ),
      },
      orderStop: {
        updateMany: jest.fn(
          (args: {
            where: { id: string; orderId: string; status: StopStatus };
            data: { status: StopStatus; arrivedAt?: Date; completedAt?: Date };
          }) => {
            const stop = assignment.order.stops.find((candidate) => candidate.id === args.where.id);
            if (
              !stop ||
              args.where.orderId !== assignment.order.id ||
              args.where.status !== stop.status
            ) {
              return Promise.resolve({ count: 0 });
            }
            stop.status = args.data.status;
            if (args.data.arrivedAt) stop.arrivedAt = args.data.arrivedAt;
            if (args.data.completedAt) stop.completedAt = args.data.completedAt;
            return Promise.resolve({ count: 1 });
          },
        ),
      },
      orderStatusHistory: {
        create: jest.fn((input: OrderHistoryInput) => {
          orderHistory.push(input.data);
          return Promise.resolve(input.data);
        }),
      },
      stopStatusHistory: {
        create: jest.fn((input: StopHistoryInput) => {
          stopHistory.push(input.data);
          return Promise.resolve(input.data);
        }),
      },
    };
    const prisma = {
      $transaction: jest.fn(
        async (callback: (client: typeof tx) => Promise<unknown>) => await callback(tx),
      ),
    } as unknown as PrismaService;
    service = new RunnerOffersService(
      prisma,
      null as never,
      null as never,
      new ExecutionStateService(),
    );
  });

  it('allows the assigned runner to start the order', async () => {
    const response = await service.startActiveOrder(runnerUserId);

    expect(response.order.status).toBe('IN_PROGRESS');
    expect(response.order.executionStartedAt).toBeInstanceOf(Date);
    expect(response.nextAction).toEqual({
      type: 'ARRIVE_STOP',
      stopId: assignment.order.stops[0]?.id,
    });
    expect(orderHistory).toHaveLength(1);
  });

  it('does not let another runner mutate the assigned order', async () => {
    await expect(service.startActiveOrder('another-runner')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(assignment.order.status).toBe('ASSIGNED');
    expect(orderHistory).toHaveLength(0);
  });

  it('enforces stop sequence', async () => {
    await service.startActiveOrder(runnerUserId);

    await expect(service.arriveAtStop(runnerUserId, assignment.order.stops[1]!.id)).rejects.toThrow(
      'Stop 2 cannot start before stop 1 is completed',
    );
    expect(stopHistory).toHaveLength(0);
  });

  it('does not complete a stop before arrival', async () => {
    await service.startActiveOrder(runnerUserId);

    await expect(service.completeStop(runnerUserId, assignment.order.stops[0]!.id)).rejects.toThrow(
      'Stop cannot transition from PENDING to COMPLETED',
    );
  });

  it('keeps duplicate mutations idempotent without duplicate history', async () => {
    const stopId = assignment.order.stops[0]!.id;
    await service.startActiveOrder(runnerUserId);
    await service.startActiveOrder(runnerUserId);
    await service.arriveAtStop(runnerUserId, stopId);
    await service.arriveAtStop(runnerUserId, stopId);
    await service.completeStop(runnerUserId, stopId);
    await service.completeStop(runnerUserId, stopId);

    expect(orderHistory).toHaveLength(1);
    expect(stopHistory).toHaveLength(2);
  });

  it('does not complete the order before every stop is complete', async () => {
    await service.startActiveOrder(runnerUserId);

    await expect(service.completeActiveOrder(runnerUserId)).rejects.toThrow(
      'Order cannot complete until every stop is completed',
    );
    expect(orderHistory).toHaveLength(1);
  });

  it('returns the completed active order and no next action', async () => {
    await service.startActiveOrder(runnerUserId);
    for (const stop of assignment.order.stops) {
      await service.arriveAtStop(runnerUserId, stop.id);
      await service.completeStop(runnerUserId, stop.id);
    }
    const completed = await service.completeActiveOrder(runnerUserId);
    const repeated = await service.completeActiveOrder(runnerUserId);

    expect(completed.order.status).toBe('COMPLETED');
    expect(completed.order.completedAt).toBeInstanceOf(Date);
    expect(completed.order.stops.every((stop) => stop.status === 'COMPLETED')).toBe(true);
    expect(completed.nextAction).toEqual({ type: 'NONE' });
    expect(repeated.order.completedAt).toEqual(completed.order.completedAt);
    expect(orderHistory).toHaveLength(2);
  });
});
