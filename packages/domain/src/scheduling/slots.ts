import { DAY_MS, HOUR_MS, MINUTE_MS } from '../time.js';
import { mergeIntervals, overlaps, type Interval } from './intervals.js';
import { expandWeeklyHours, type WeeklyHours } from './weekly-hours.js';

/** A session cannot be booked less than this long before it starts. */
export const MINIMUM_BOOKING_NOTICE_MS = 2 * HOUR_MS;
/** Nor further ahead than this. */
export const BOOKING_HORIZON_MS = 90 * DAY_MS;

/**
 * Slots start on the quarter hour. Every time zone's offset is a multiple of 15 minutes, so this is
 * also the quarter hour on the practitioner's clock, and the same slots come out for any range.
 */
const SLOT_STEP_MS = 15 * MINUTE_MS;

export interface Availability {
  readonly timeZone: string;
  readonly weeklyHours: readonly WeeklyHours[];
  /** One-off openings outside the weekly hours. */
  readonly extraHours: readonly Interval[];
  /** Times nobody can book: time off and existing bookings, each with its own buffer included. */
  readonly unavailable: readonly Interval[];
}

export interface SessionLength {
  readonly durationMinutes: number;
  /** Kept free after the session, before the next one may start. */
  readonly bufferMinutes: number;
}

/** Every start time in `range` at which the whole session fits, given the notice and the horizon. */
export function findSlots(
  availability: Availability,
  { durationMinutes, bufferMinutes }: SessionLength,
  range: Interval,
  now: Date,
): Interval[] {
  const bookable: Interval = {
    startsAt: laterOf(range.startsAt, new Date(now.getTime() + MINIMUM_BOOKING_NOTICE_MS)),
    endsAt: earlierOf(range.endsAt, new Date(now.getTime() + BOOKING_HORIZON_MS)),
  };
  if (bookable.startsAt >= bookable.endsAt) {
    return [];
  }
  const durationMs = durationMinutes * MINUTE_MS;
  // A session may start before midnight and end after it, on hours that belong to the next day.
  const covered = { ...bookable, endsAt: new Date(bookable.endsAt.getTime() + durationMs) };
  const open = mergeIntervals([
    ...expandWeeklyHours(availability.weeklyHours, availability.timeZone, covered),
    ...availability.extraHours,
  ]);
  const occupiedMs = durationMs + bufferMinutes * MINUTE_MS;

  return open.flatMap((window) => {
    const slots: Interval[] = [];
    const firstStart = laterOf(window.startsAt, bookable.startsAt).getTime();
    const lastStart = window.endsAt.getTime() - durationMs;
    for (
      let start = Math.ceil(firstStart / SLOT_STEP_MS) * SLOT_STEP_MS;
      start <= lastStart && start < bookable.endsAt.getTime();
      start += SLOT_STEP_MS
    ) {
      const occupied = { startsAt: new Date(start), endsAt: new Date(start + occupiedMs) };
      if (!availability.unavailable.some((busy) => overlaps(busy, occupied))) {
        slots.push({ startsAt: occupied.startsAt, endsAt: new Date(start + durationMs) });
      }
    }
    return slots;
  });
}

/** Whether a session may start at exactly `startsAt`: the same rules that produce the offered slots. */
export function isOfferedSlot(
  availability: Availability,
  length: SessionLength,
  startsAt: Date,
  now: Date,
): boolean {
  const instant = { startsAt, endsAt: new Date(startsAt.getTime() + 1) };
  return findSlots(availability, length, instant, now).length > 0;
}

function laterOf(a: Date, b: Date): Date {
  return a > b ? a : b;
}

function earlierOf(a: Date, b: Date): Date {
  return a < b ? a : b;
}
