import { ConflictException } from '@nestjs/common';

import { type ExecutionOrderState, ExecutionStateService } from './execution-state.service';

describe('ExecutionStateService', () => {
  const service = new ExecutionStateService();
  const startedAt = new Date('2026-07-31T12:00:00.000Z');
  const arrivedAt = new Date('2026-07-31T12:05:00.000Z');
  const completedAt = new Date('2026-07-31T12:10:00.000Z');

  const assigned = (): ExecutionOrderState => ({
    status: 'ASSIGNED',
    hasActiveAssignment: true,
    executionStartedAt: null,
    completedAt: null,
    stops: [
      { id: 'stop-1', sequence: 1, status: 'PENDING', arrivedAt: null, completedAt: null },
      { id: 'stop-2', sequence: 2, status: 'PENDING', arrivedAt: null, completedAt: null },
    ],
  });

  it('starts only an assigned order and records an immutable-history change', () => {
    const result = service.startOrder(assigned(), startedAt);

    expect(result.state.status).toBe('IN_PROGRESS');
    expect(result.state.executionStartedAt).toEqual(startedAt);
    expect(result.history).toEqual([
      {
        aggregate: 'ORDER',
        previousStatus: 'ASSIGNED',
        newStatus: 'IN_PROGRESS',
        occurredAt: startedAt,
      },
    ]);
  });

  it('rejects execution without an active assignment', () => {
    expect(() =>
      service.startOrder({ ...assigned(), hasActiveAssignment: false }, startedAt),
    ).toThrow('Order execution requires an active assignment');
  });

  it('rejects order execution from a non-assigned state', () => {
    expect(() =>
      service.startOrder({ ...assigned(), status: 'PAYMENT_CONFIRMED' }, startedAt),
    ).toThrow('Order cannot start execution from PAYMENT_CONFIRMED');
  });

  it('treats repeated order start as idempotent and preserves its timestamp', () => {
    const started = service.startOrder(assigned(), startedAt).state;
    const repeated = service.startOrder(started, completedAt);

    expect(repeated.state).toBe(started);
    expect(repeated.state.executionStartedAt).toEqual(startedAt);
    expect(repeated.history).toEqual([]);
  });

  it('moves the current stop from PENDING to ARRIVED to COMPLETED with timestamps', () => {
    const started = service.startOrder(assigned(), startedAt).state;
    const arrived = service.arriveAtStop(started, 'stop-1', arrivedAt);
    const completed = service.completeStop(arrived.state, 'stop-1', completedAt);

    expect(arrived.state.stops[0]).toMatchObject({ status: 'ARRIVED', arrivedAt });
    expect(completed.state.stops[0]).toMatchObject({
      status: 'COMPLETED',
      arrivedAt,
      completedAt,
    });
    expect(completed.history[0]).toMatchObject({
      aggregate: 'STOP',
      stopId: 'stop-1',
      previousStatus: 'ARRIVED',
      newStatus: 'COMPLETED',
    });
  });

  it('blocks a later stop until every earlier stop is completed', () => {
    const started = service.startOrder(assigned(), startedAt).state;

    expect(() => service.arriveAtStop(started, 'stop-2', arrivedAt)).toThrow(
      'Stop 2 cannot start before stop 1 is completed',
    );
  });

  it('rejects invalid stop transitions clearly', () => {
    const started = service.startOrder(assigned(), startedAt).state;

    expect(() => service.completeStop(started, 'stop-1', completedAt)).toThrow(
      'Stop cannot transition from PENDING to COMPLETED',
    );
    expect(() => service.arriveAtStop(started, 'unknown', arrivedAt)).toThrow(ConflictException);
  });

  it('keeps repeated stop arrival and completion idempotent', () => {
    const started = service.startOrder(assigned(), startedAt).state;
    const arrived = service.arriveAtStop(started, 'stop-1', arrivedAt).state;
    const repeatedArrival = service.arriveAtStop(arrived, 'stop-1', completedAt);
    const completed = service.completeStop(arrived, 'stop-1', completedAt).state;
    const repeatedCompletion = service.completeStop(completed, 'stop-1', new Date());

    expect(repeatedArrival.state).toBe(arrived);
    expect(repeatedArrival.state.stops[0]?.arrivedAt).toEqual(arrivedAt);
    expect(repeatedArrival.history).toEqual([]);
    expect(repeatedCompletion.state).toBe(completed);
    expect(repeatedCompletion.history).toEqual([]);
  });

  it('completes an order only after every stop is completed and is idempotent', () => {
    let state = service.startOrder(assigned(), startedAt).state;
    expect(() => service.completeOrder(state, completedAt)).toThrow(
      'Order cannot complete until every stop is completed',
    );

    state = service.completeStop(
      service.arriveAtStop(state, 'stop-1', arrivedAt).state,
      'stop-1',
      completedAt,
    ).state;
    state = service.completeStop(
      service.arriveAtStop(state, 'stop-2', arrivedAt).state,
      'stop-2',
      completedAt,
    ).state;
    const completed = service.completeOrder(state, completedAt);
    const repeated = service.completeOrder(completed.state, new Date());

    expect(completed.state.status).toBe('COMPLETED');
    expect(completed.state.completedAt).toEqual(completedAt);
    expect(completed.history[0]).toMatchObject({
      aggregate: 'ORDER',
      previousStatus: 'IN_PROGRESS',
      newStatus: 'COMPLETED',
    });
    expect(repeated.state).toBe(completed.state);
    expect(repeated.history).toEqual([]);
  });
});
