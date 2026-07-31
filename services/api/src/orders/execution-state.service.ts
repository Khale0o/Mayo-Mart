import { ConflictException, Injectable } from '@nestjs/common';

import type { OrderStatus, StopStatus } from '../generated/prisma/enums';

export interface ExecutionStopState {
  readonly id: string;
  readonly sequence: number;
  readonly status: StopStatus;
  readonly arrivedAt: Date | null;
  readonly completedAt: Date | null;
}

export interface ExecutionOrderState {
  readonly status: OrderStatus;
  readonly hasActiveAssignment: boolean;
  readonly executionStartedAt: Date | null;
  readonly completedAt: Date | null;
  readonly stops: readonly ExecutionStopState[];
}

export type ExecutionHistoryChange =
  | {
      readonly aggregate: 'ORDER';
      readonly previousStatus: OrderStatus;
      readonly newStatus: OrderStatus;
      readonly occurredAt: Date;
    }
  | {
      readonly aggregate: 'STOP';
      readonly stopId: string;
      readonly previousStatus: StopStatus;
      readonly newStatus: StopStatus;
      readonly occurredAt: Date;
    };

export interface ExecutionStateResult {
  readonly state: ExecutionOrderState;
  readonly history: readonly ExecutionHistoryChange[];
}

@Injectable()
export class ExecutionStateService {
  public startOrder(state: ExecutionOrderState, occurredAt: Date): ExecutionStateResult {
    this.assertAssigned(state);
    if (state.status === 'IN_PROGRESS') return this.unchanged(state);
    if (state.status !== 'ASSIGNED') {
      throw new ConflictException(`Order cannot start execution from ${state.status}`);
    }
    return {
      state: { ...state, status: 'IN_PROGRESS', executionStartedAt: occurredAt },
      history: [
        {
          aggregate: 'ORDER',
          previousStatus: 'ASSIGNED',
          newStatus: 'IN_PROGRESS',
          occurredAt,
        },
      ],
    };
  }

  public arriveAtStop(
    state: ExecutionOrderState,
    stopId: string,
    occurredAt: Date,
  ): ExecutionStateResult {
    this.assertInProgress(state);
    const stop = this.stop(state, stopId);
    if (stop.status === 'ARRIVED') return this.unchanged(state);
    if (stop.status !== 'PENDING') {
      throw new ConflictException(`Stop cannot transition from ${stop.status} to ARRIVED`);
    }
    this.assertEarlierStopsCompleted(state, stop);
    return this.updateStop(state, stop, 'ARRIVED', occurredAt);
  }

  public completeStop(
    state: ExecutionOrderState,
    stopId: string,
    occurredAt: Date,
  ): ExecutionStateResult {
    this.assertInProgress(state);
    const stop = this.stop(state, stopId);
    if (stop.status === 'COMPLETED') return this.unchanged(state);
    if (stop.status !== 'ARRIVED') {
      throw new ConflictException(`Stop cannot transition from ${stop.status} to COMPLETED`);
    }
    this.assertEarlierStopsCompleted(state, stop);
    return this.updateStop(state, stop, 'COMPLETED', occurredAt);
  }

  public completeOrder(state: ExecutionOrderState, occurredAt: Date): ExecutionStateResult {
    if (state.status === 'COMPLETED') return this.unchanged(state);
    this.assertInProgress(state);
    if (state.stops.some((stop) => stop.status !== 'COMPLETED')) {
      throw new ConflictException('Order cannot complete until every stop is completed');
    }
    return {
      state: { ...state, status: 'COMPLETED', completedAt: occurredAt },
      history: [
        {
          aggregate: 'ORDER',
          previousStatus: 'IN_PROGRESS',
          newStatus: 'COMPLETED',
          occurredAt,
        },
      ],
    };
  }

  private assertAssigned(state: ExecutionOrderState): void {
    if (!state.hasActiveAssignment) {
      throw new ConflictException('Order execution requires an active assignment');
    }
  }

  private assertInProgress(state: ExecutionOrderState): void {
    this.assertAssigned(state);
    if (state.status !== 'IN_PROGRESS') {
      throw new ConflictException(
        `Stop execution requires an IN_PROGRESS order, got ${state.status}`,
      );
    }
  }

  private assertEarlierStopsCompleted(
    state: ExecutionOrderState,
    target: ExecutionStopState,
  ): void {
    const blocking = state.stops.find(
      (stop) => stop.sequence < target.sequence && stop.status !== 'COMPLETED',
    );
    if (blocking) {
      throw new ConflictException(
        `Stop ${target.sequence} cannot start before stop ${blocking.sequence} is completed`,
      );
    }
  }

  private stop(state: ExecutionOrderState, stopId: string): ExecutionStopState {
    const stop = state.stops.find((candidate) => candidate.id === stopId);
    if (!stop) throw new ConflictException(`Stop ${stopId} does not belong to the order`);
    return stop;
  }

  private updateStop(
    state: ExecutionOrderState,
    stop: ExecutionStopState,
    status: 'ARRIVED' | 'COMPLETED',
    occurredAt: Date,
  ): ExecutionStateResult {
    const changed: ExecutionStopState = {
      ...stop,
      status,
      ...(status === 'ARRIVED' ? { arrivedAt: occurredAt } : { completedAt: occurredAt }),
    };
    return {
      state: {
        ...state,
        stops: state.stops.map((candidate) => (candidate.id === stop.id ? changed : candidate)),
      },
      history: [
        {
          aggregate: 'STOP',
          stopId: stop.id,
          previousStatus: stop.status,
          newStatus: status,
          occurredAt,
        },
      ],
    };
  }

  private unchanged(state: ExecutionOrderState): ExecutionStateResult {
    return { state, history: [] };
  }
}
