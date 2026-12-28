import type { Interval } from './intervals.js';

export const MINUTES_PER_DAY = 24 * 60;

/** ISO weekday: 1 is Monday, 7 is Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * Hours repeated every week, as wall-clock minutes from midnight in the practitioner's own time
 * zone, so "09:00" stays 09:00 when the clocks change. `endMinute` may be 1440: midnight.
 */
export interface WeeklyHours {
  readonly weekday: Weekday;
  readonly startMinute: number;
  readonly endMinute: number;
}

export function isWeekday(value: number): value is Weekday {
  return Number.isInteger(value) && value >= 1 && value <= 7;
}

/** True when two entries for the same weekday share any time. Touching entries are fine. */
export function hasOverlappingHours(hours: readonly WeeklyHours[]): boolean {
  const sorted = hours.toSorted(
    (a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute || a.endMinute - b.endMinute,
  );
  return sorted.some((current, index) => {
    const next = sorted[index + 1];
    return next?.weekday === current.weekday && next.startMinute < current.endMinute;
  });
}

/**
 * The actual spans of time those hours cover on every local date from `range`'s first to its last.
 * Hours inside a skipped hour (clocks going forward) shrink or vanish; hours across a repeated one
 * (clocks going back) really are longer.
 */
export function expandWeeklyHours(
  hours: readonly WeeklyHours[],
  timeZone: string,
  range: Interval,
): Interval[] {
  const lastDate = toLocalDate(range.endsAt, timeZone);
  const intervals: Interval[] = [];
  for (
    let date = toLocalDate(range.startsAt, timeZone);
    Temporal.PlainDate.compare(date, lastDate) <= 0;
    date = date.add({ days: 1 })
  ) {
    for (const { weekday, startMinute, endMinute } of hours) {
      if (weekday === date.dayOfWeek) {
        const startsAt = toInstant(date, startMinute, timeZone);
        const endsAt = toInstant(date, endMinute, timeZone);
        if (startsAt < endsAt) {
          intervals.push({ startsAt, endsAt });
        }
      }
    }
  }
  return intervals;
}

function toLocalDate(instant: Date, timeZone: string): Temporal.PlainDate {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime())
    .toZonedDateTimeISO(timeZone)
    .toPlainDate();
}

function toInstant(date: Temporal.PlainDate, minuteOfDay: number, timeZone: string): Date {
  const local = date.toPlainDateTime().add({ minutes: minuteOfDay });
  return new Date(local.toZonedDateTime(timeZone).epochMilliseconds);
}
