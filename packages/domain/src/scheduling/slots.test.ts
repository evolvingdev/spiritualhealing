import { describe, expect, it } from 'vitest';
import { mergeIntervals, overlaps, type Interval } from './intervals.js';
import {
  BOOKING_HORIZON_MS,
  findSlots,
  isOfferedSlot,
  MINIMUM_BOOKING_NOTICE_MS,
  type Availability,
} from './slots.js';
import { expandWeeklyHours, hasOverlappingHours, type WeeklyHours } from './weekly-hours.js';

const at = (iso: string): Date => new Date(iso);
const span = (startsAt: string, endsAt: string): Interval => ({
  startsAt: at(startsAt),
  endsAt: at(endsAt),
});
const starts = (slots: readonly Interval[]): string[] =>
  slots.map(({ startsAt }) => startsAt.toISOString().slice(0, 16));

const HOUR_LONG = { durationMinutes: 60, bufferMinutes: 0 };
/** Monday 4 January 2027, 09:00-11:00 in India is 03:30-05:30 UTC. */
const MONDAY_MORNING: WeeklyHours = { weekday: 1, startMinute: 9 * 60, endMinute: 11 * 60 };
const MONDAY = span('2027-01-03T18:30:00Z', '2027-01-04T18:30:00Z');
const LONG_BEFORE = at('2026-12-28T00:00:00Z');

const india = (overrides: Partial<Availability> = {}): Availability => ({
  timeZone: 'Asia/Kolkata',
  weeklyHours: [MONDAY_MORNING],
  extraHours: [],
  unavailable: [],
  ...overrides,
});

describe('overlaps and mergeIntervals', () => {
  it('treats an interval as ending just before its end', () => {
    const morning = span('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z');
    expect(overlaps(morning, span('2027-01-04T10:00:00Z', '2027-01-04T11:00:00Z'))).toBe(false);
    expect(overlaps(morning, span('2027-01-04T09:59:59Z', '2027-01-04T11:00:00Z'))).toBe(true);
  });

  it('joins overlapping and touching intervals, whatever their order, and drops empty ones', () => {
    expect(
      mergeIntervals([
        span('2027-01-04T12:00:00Z', '2027-01-04T13:00:00Z'),
        span('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z'),
        span('2027-01-04T10:00:00Z', '2027-01-04T11:00:00Z'),
        span('2027-01-04T09:15:00Z', '2027-01-04T09:30:00Z'),
        span('2027-01-04T20:00:00Z', '2027-01-04T20:00:00Z'),
      ]),
    ).toEqual([
      span('2027-01-04T09:00:00Z', '2027-01-04T11:00:00Z'),
      span('2027-01-04T12:00:00Z', '2027-01-04T13:00:00Z'),
    ]);
  });
});

describe('hasOverlappingHours', () => {
  it('allows touching hours and the same hours on different days', () => {
    expect(
      hasOverlappingHours([
        { weekday: 1, startMinute: 600, endMinute: 660 },
        { weekday: 1, startMinute: 540, endMinute: 600 },
        { weekday: 2, startMinute: 540, endMinute: 660 },
      ]),
    ).toBe(false);
  });

  it('finds hours that share a minute', () => {
    expect(
      hasOverlappingHours([
        { weekday: 3, startMinute: 599, endMinute: 660 },
        { weekday: 3, startMinute: 540, endMinute: 600 },
      ]),
    ).toBe(true);
  });
});

describe('expandWeeklyHours', () => {
  const nightHours: WeeklyHours = { weekday: 7, startMinute: 60, endMinute: 4 * 60 };

  it('uses the weekday on the practitioner’s calendar, not in UTC', () => {
    const earlyMonday: WeeklyHours = { weekday: 1, startMinute: 0, endMinute: 60 };
    expect(expandWeeklyHours([earlyMonday], 'Asia/Kolkata', MONDAY)).toEqual([
      span('2027-01-03T18:30:00Z', '2027-01-03T19:30:00Z'),
    ]);
  });

  it('reaches midnight exactly', () => {
    const evening: WeeklyHours = { weekday: 1, startMinute: 23 * 60, endMinute: 24 * 60 };
    expect(expandWeeklyHours([evening], 'Asia/Kolkata', MONDAY)).toEqual([
      span('2027-01-04T17:30:00Z', '2027-01-04T18:30:00Z'),
    ]);
  });

  it('is an hour shorter the night the clocks go forward', () => {
    const range = span('2027-03-14T05:00:00Z', '2027-03-15T03:00:00Z');
    expect(expandWeeklyHours([nightHours], 'America/New_York', range)).toEqual([
      span('2027-03-14T06:00:00Z', '2027-03-14T08:00:00Z'),
    ]);
  });

  it('is an hour longer the night the clocks go back', () => {
    const range = span('2027-11-07T04:00:00Z', '2027-11-08T04:00:00Z');
    expect(expandWeeklyHours([nightHours], 'America/New_York', range)).toEqual([
      span('2027-11-07T05:00:00Z', '2027-11-07T09:00:00Z'),
    ]);
  });

  it('drops hours that fall entirely inside the skipped hour', () => {
    const skipped: WeeklyHours = { weekday: 7, startMinute: 120, endMinute: 180 };
    const range = span('2027-03-14T05:00:00Z', '2027-03-15T03:00:00Z');
    expect(expandWeeklyHours([skipped], 'America/New_York', range)).toEqual([]);
  });
});

describe('findSlots', () => {
  it('offers every quarter hour at which the whole session fits', () => {
    const slots = findSlots(india(), HOUR_LONG, MONDAY, LONG_BEFORE);
    expect(starts(slots)).toEqual([
      '2027-01-04T03:30',
      '2027-01-04T03:45',
      '2027-01-04T04:00',
      '2027-01-04T04:15',
      '2027-01-04T04:30',
    ]);
    expect(slots.at(-1)?.endsAt).toEqual(at('2027-01-04T05:30:00Z'));
  });

  it('keeps clear of unavailable time, and lets a slot start the moment it ends', () => {
    const busy = span('2027-01-04T03:30:00Z', '2027-01-04T04:30:00Z');
    const slots = findSlots(india({ unavailable: [busy] }), HOUR_LONG, MONDAY, LONG_BEFORE);
    expect(starts(slots)).toEqual(['2027-01-04T04:30']);
  });

  it('needs the buffer to be free too, but not to be inside working hours', () => {
    const buffered = { durationMinutes: 60, bufferMinutes: 15 };
    expect(starts(findSlots(india(), buffered, MONDAY, LONG_BEFORE))).toContain('2027-01-04T04:30');

    const later = span('2027-01-04T05:30:00Z', '2027-01-04T06:30:00Z');
    const slots = findSlots(india({ unavailable: [later] }), buffered, MONDAY, LONG_BEFORE);
    expect(starts(slots)).not.toContain('2027-01-04T04:30');
    expect(starts(slots)).toContain('2027-01-04T04:15');
  });

  it('joins extra hours to the weekly hours they touch', () => {
    const extra = span('2027-01-04T05:30:00Z', '2027-01-04T06:00:00Z');
    const slots = findSlots(india({ extraHours: [extra] }), HOUR_LONG, MONDAY, LONG_BEFORE);
    expect(starts(slots).at(-1)).toBe('2027-01-04T05:00');
  });

  it('starts extra hours on the next quarter hour', () => {
    const extra = span('2027-01-04T10:07:00Z', '2027-01-04T11:20:00Z');
    const slots = findSlots(
      india({ weeklyHours: [], extraHours: [extra] }),
      HOUR_LONG,
      MONDAY,
      LONG_BEFORE,
    );
    expect(starts(slots)).toEqual(['2027-01-04T10:15']);
  });

  it('allows a slot exactly at the minimum notice, and none a millisecond later', () => {
    const lastSlot = at('2027-01-04T04:30:00Z');
    const justInTime = new Date(lastSlot.getTime() - MINIMUM_BOOKING_NOTICE_MS);
    expect(starts(findSlots(india(), HOUR_LONG, MONDAY, justInTime))).toEqual(['2027-01-04T04:30']);
    const tooLate = new Date(justInTime.getTime() + 1);
    expect(findSlots(india(), HOUR_LONG, MONDAY, tooLate)).toEqual([]);
  });

  it('offers nothing at or beyond the booking horizon', () => {
    const firstSlot = at('2027-01-04T03:30:00Z');
    const exactlyAtHorizon = new Date(firstSlot.getTime() - BOOKING_HORIZON_MS);
    expect(findSlots(india(), HOUR_LONG, MONDAY, exactlyAtHorizon)).toEqual([]);
    const justInside = new Date(exactlyAtHorizon.getTime() + 1);
    expect(starts(findSlots(india(), HOUR_LONG, MONDAY, justInside))).toEqual(['2027-01-04T03:30']);
  });

  it('offers the same slots however the range is cut', () => {
    const always = india({
      weeklyHours: ([1, 2, 3, 4, 5, 6, 7] as const).map((weekday) => ({
        weekday,
        startMinute: 0,
        endMinute: 1440,
      })),
    });
    const whole = findSlots(always, HOUR_LONG, MONDAY, LONG_BEFORE);
    const noon = at('2027-01-04T12:00:00Z');
    const halves = [
      ...findSlots(always, HOUR_LONG, { ...MONDAY, endsAt: noon }, LONG_BEFORE),
      ...findSlots(always, HOUR_LONG, { ...MONDAY, startsAt: noon }, LONG_BEFORE),
    ];
    expect(starts(halves)).toEqual(starts(whole));
  });
});

describe('sessions across midnight', () => {
  const lateNight = india({
    weeklyHours: [
      { weekday: 1, startMinute: 22 * 60, endMinute: 24 * 60 },
      { weekday: 2, startMinute: 0, endMinute: 2 * 60 },
    ],
  });

  it('can be booked exactly when they are listed', () => {
    const night = span('2027-01-04T16:30:00Z', '2027-01-04T20:30:00Z');
    const listed = findSlots(lateNight, HOUR_LONG, night, LONG_BEFORE);
    // 23:30 in India on Monday, ending on Tuesday.
    expect(starts(listed)).toContain('2027-01-04T18:00');
    for (const { startsAt } of listed) {
      expect(isOfferedSlot(lateNight, HOUR_LONG, startsAt, LONG_BEFORE)).toBe(true);
    }
  });
});

describe('isOfferedSlot', () => {
  it('agrees with the slots that are listed', () => {
    const check = (iso: string) => isOfferedSlot(india(), HOUR_LONG, at(iso), LONG_BEFORE);
    expect(check('2027-01-04T03:30:00Z')).toBe(true);
    expect(check('2027-01-04T04:30:00Z')).toBe(true);
    expect(check('2027-01-04T04:45:00Z')).toBe(false);
    expect(check('2027-01-04T03:31:00Z')).toBe(false);
    expect(check('2027-01-04T03:30:00.001Z')).toBe(false);
    expect(check('2027-01-05T03:30:00Z')).toBe(false);
  });
});
