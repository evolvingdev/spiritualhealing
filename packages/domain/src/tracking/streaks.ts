import { daysBetween, type CalendarDate } from './calendar.js';

export type PracticeFrequency = 'daily' | 'weekly';

export interface Streak {
  /** Days or weeks in a row, up to now. */
  readonly current: number;
  readonly longest: number;
}

const DAYS_PER_WEEK = 7;
/** A Monday, so that weeks run from Monday to Sunday. */
const EPOCH_MONDAY: CalendarDate = '1970-01-05';

/**
 * Consecutive days (or weeks) with at least one session. The current streak survives until a
 * whole day (or week) has been missed: someone who has not practised yet today has not broken it.
 */
export function calculateStreak(
  dates: readonly CalendarDate[],
  frequency: PracticeFrequency,
  today: CalendarDate,
): Streak {
  const toPeriod = (date: CalendarDate): number => {
    const days = daysBetween(EPOCH_MONDAY, date);
    return frequency === 'daily' ? days : Math.floor(days / DAYS_PER_WEEK);
  };
  const thisPeriod = toPeriod(today);
  const periods = [...new Set(dates.map(toPeriod))].toSorted((a, b) => a - b);

  let longest = 0;
  let run = 0;
  let previous: number | null = null;
  for (const period of periods) {
    run = previous !== null && period === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = period;
  }
  const isAlive = previous !== null && previous >= thisPeriod - 1;
  return { current: isAlive ? run : 0, longest };
}
