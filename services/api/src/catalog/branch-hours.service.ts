import { Injectable } from '@nestjs/common';

interface Interval {
  dayOfWeek?: number;
  opensAtMinute: number;
  closesAtMinute: number;
  isOvernight: boolean;
}

interface ExceptionDay {
  localDate: Date;
  isClosed: boolean;
  intervals: Interval[];
}

export interface BranchHoursInput {
  timeZone: string;
  availabilityState: 'OPEN' | 'CLOSED' | 'BUSY' | 'TEMPORARILY_UNAVAILABLE' | 'INACTIVE';
  temporaryClosedFrom: Date | null;
  temporaryClosedUntil: Date | null;
  scheduleVerifiedAt: Date | null;
  openingIntervals: Array<Interval & { dayOfWeek: number }>;
  hoursExceptions: ExceptionDay[];
}

export interface BranchOpeningEvaluation {
  openNow: boolean;
  nextOpeningAt: Date | null;
}

const weekDays = new Map([
  ['Sun', 0],
  ['Mon', 1],
  ['Tue', 2],
  ['Wed', 3],
  ['Thu', 4],
  ['Fri', 5],
  ['Sat', 6],
]);

@Injectable()
export class BranchHoursService {
  private readonly formatters = new Map<string, Intl.DateTimeFormat>();

  public evaluate(branch: BranchHoursInput, now = new Date()): BranchOpeningEvaluation {
    if (branch.timeZone !== 'Africa/Cairo' || !branch.scheduleVerifiedAt) {
      return { openNow: false, nextOpeningAt: null };
    }
    if (branch.availabilityState === 'INACTIVE' || branch.availabilityState === 'CLOSED') {
      return { openNow: false, nextOpeningAt: null };
    }

    const temporarilyClosed = this.isTemporaryClosure(branch, now);
    if (
      branch.availabilityState === 'BUSY' ||
      (branch.availabilityState === 'TEMPORARILY_UNAVAILABLE' && !temporarilyClosed)
    ) {
      return { openNow: false, nextOpeningAt: null };
    }
    const openNow =
      branch.availabilityState === 'OPEN' &&
      !temporarilyClosed &&
      this.isScheduledOpen(branch, now);
    if (openNow) return { openNow: true, nextOpeningAt: null };

    const searchFrom =
      temporarilyClosed && branch.temporaryClosedUntil && branch.temporaryClosedUntil > now
        ? branch.temporaryClosedUntil
        : now;
    const firstMinute = searchFrom > now ? 0 : 1;
    for (let minute = firstMinute; minute <= 8 * 24 * 60; minute += 1) {
      const candidate = new Date(searchFrom.getTime() + minute * 60_000);
      if (!this.isTemporaryClosure(branch, candidate) && this.isScheduledOpen(branch, candidate)) {
        candidate.setUTCSeconds(0, 0);
        return { openNow: false, nextOpeningAt: candidate };
      }
    }
    return { openNow: false, nextOpeningAt: null };
  }

  private isTemporaryClosure(branch: BranchHoursInput, instant: Date): boolean {
    return Boolean(
      branch.temporaryClosedFrom &&
      branch.temporaryClosedUntil &&
      instant >= branch.temporaryClosedFrom &&
      instant < branch.temporaryClosedUntil,
    );
  }

  private isScheduledOpen(branch: BranchHoursInput, instant: Date): boolean {
    const local = this.localParts(instant, branch.timeZone);
    const currentIntervals = this.intervalsForDate(branch, local.date, local.dayOfWeek);
    if (
      currentIntervals.some((interval) =>
        interval.isOvernight
          ? local.minute >= interval.opensAtMinute
          : local.minute >= interval.opensAtMinute && local.minute < interval.closesAtMinute,
      )
    ) {
      return true;
    }
    const previousInstant = new Date(instant.getTime() - 24 * 60 * 60 * 1000);
    const previous = this.localParts(previousInstant, branch.timeZone);
    return this.intervalsForDate(branch, previous.date, previous.dayOfWeek).some(
      (interval) => interval.isOvernight && local.minute < interval.closesAtMinute,
    );
  }

  private intervalsForDate(
    branch: BranchHoursInput,
    localDate: string,
    dayOfWeek: number,
  ): Interval[] {
    const exception = branch.hoursExceptions.find(
      (item) => item.localDate.toISOString().slice(0, 10) === localDate,
    );
    if (exception) return exception.isClosed ? [] : exception.intervals;
    return branch.openingIntervals.filter((interval) => interval.dayOfWeek === dayOfWeek);
  }

  private localParts(
    instant: Date,
    timeZone: string,
  ): {
    date: string;
    dayOfWeek: number;
    minute: number;
  } {
    let formatter = this.formatters.get(timeZone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
      this.formatters.set(timeZone, formatter);
    }
    const parts = formatter.formatToParts(instant);
    const part = (type: Intl.DateTimeFormatPartTypes): string =>
      parts.find((item) => item.type === type)?.value ?? '';
    return {
      date: `${part('year')}-${part('month')}-${part('day')}`,
      dayOfWeek: weekDays.get(part('weekday')) ?? -1,
      minute: Number(part('hour')) * 60 + Number(part('minute')),
    };
  }
}
