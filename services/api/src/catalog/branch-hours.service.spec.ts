import { BranchHoursService, type BranchHoursInput } from './branch-hours.service';

const weekly = (overrides: Partial<BranchHoursInput> = {}): BranchHoursInput => ({
  timeZone: 'Africa/Cairo',
  availabilityState: 'OPEN',
  temporaryClosedFrom: null,
  temporaryClosedUntil: null,
  scheduleVerifiedAt: new Date('2026-01-01T00:00:00Z'),
  openingIntervals: [{ dayOfWeek: 5, opensAtMinute: 600, closesAtMinute: 720, isOvernight: false }],
  hoursExceptions: [],
  ...overrides,
});

describe('BranchHoursService', () => {
  const service = new BranchHoursService();

  it('evaluates ordinary Cairo weekly hours and the next opening', () => {
    expect(service.evaluate(weekly(), new Date('2026-01-02T08:30:00Z')).openNow).toBe(true);
    const closed = service.evaluate(weekly(), new Date('2026-01-02T07:00:00Z'));
    expect(closed.openNow).toBe(false);
    expect(closed.nextOpeningAt?.toISOString()).toBe('2026-01-02T08:00:00.000Z');
  });

  it('supports multiple intervals in one day', () => {
    const branch = weekly({
      openingIntervals: [
        { dayOfWeek: 5, opensAtMinute: 480, closesAtMinute: 600, isOvernight: false },
        { dayOfWeek: 5, opensAtMinute: 900, closesAtMinute: 1080, isOvernight: false },
      ],
    });
    expect(service.evaluate(branch, new Date('2026-01-02T14:00:00Z')).openNow).toBe(true);
  });

  it('carries an overnight interval into the next local day', () => {
    const branch = weekly({
      openingIntervals: [
        { dayOfWeek: 5, opensAtMinute: 1320, closesAtMinute: 120, isOvernight: true },
      ],
    });
    expect(service.evaluate(branch, new Date('2026-01-02T23:30:00Z')).openNow).toBe(true);
  });

  it('uses date-specific intervals instead of weekly hours', () => {
    const branch = weekly({
      hoursExceptions: [
        {
          localDate: new Date('2026-01-02T00:00:00Z'),
          isClosed: false,
          intervals: [{ opensAtMinute: 780, closesAtMinute: 840, isOvernight: false }],
        },
      ],
    });
    expect(service.evaluate(branch, new Date('2026-01-02T08:30:00Z')).openNow).toBe(false);
    expect(service.evaluate(branch, new Date('2026-01-02T11:30:00Z')).openNow).toBe(true);
  });

  it('honors a closed-day exception', () => {
    const branch = weekly({
      hoursExceptions: [
        { localDate: new Date('2026-01-02T00:00:00Z'), isClosed: true, intervals: [] },
      ],
    });
    expect(service.evaluate(branch, new Date('2026-01-02T08:30:00Z')).openNow).toBe(false);
  });

  it('lets temporary closure override a valid schedule', () => {
    const branch = weekly({
      temporaryClosedFrom: new Date('2026-01-02T08:00:00Z'),
      temporaryClosedUntil: new Date('2026-01-02T09:00:00Z'),
    });
    const result = service.evaluate(branch, new Date('2026-01-02T08:30:00Z'));
    expect(result.openNow).toBe(false);
    expect(result.nextOpeningAt?.toISOString()).toBe('2026-01-02T09:00:00.000Z');
  });

  it.each(['BUSY', 'TEMPORARILY_UNAVAILABLE'] as const)(
    'does not report %s as open or orderable',
    (availabilityState) => {
      expect(
        service.evaluate(weekly({ availabilityState }), new Date('2026-01-02T08:30:00Z')).openNow,
      ).toBe(false);
    },
  );

  it.each(['CLOSED', 'INACTIVE'] as const)(
    'does not promise a next opening for %s',
    (availabilityState) => {
      expect(
        service.evaluate(weekly({ availabilityState }), new Date('2026-01-02T08:30:00Z')),
      ).toEqual({ openNow: false, nextOpeningAt: null });
    },
  );

  it('uses Cairo DST rules rather than a fixed UTC offset', () => {
    const result = service.evaluate(weekly(), new Date('2026-07-03T07:30:00Z'));
    expect(result.openNow).toBe(true);
  });

  it('withholds next-opening claims when the schedule is unverified', () => {
    expect(
      service.evaluate(weekly({ scheduleVerifiedAt: null }), new Date('2026-01-02T08:30:00Z')),
    ).toEqual({ openNow: false, nextOpeningAt: null });
  });
});
