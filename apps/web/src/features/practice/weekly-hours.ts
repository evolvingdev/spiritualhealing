import type { WeeklyAvailability } from '@spiritualhealing/shared';

export type WeeklyHoursEntry = WeeklyAvailability['weeklyHours'][number];
export type Weekday = WeeklyHoursEntry['weekday'];

/** ISO weekdays: 1 is Monday. */
export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];
const WORKING_DAYS: readonly Weekday[] = [1, 2, 3, 4, 5];

export interface Period {
  /** Identifies the row while it is edited; never sent. */
  readonly key: string;
  readonly start: string;
  readonly end: string;
}

export type WeekDraft = Readonly<Record<Weekday, readonly Period[]>>;

/** Midnight at the end of a day is `24:00` to the API, but a time input can only show `00:00`. */
const END_OF_DAY = '24:00';
const MIDNIGHT = '00:00';

export function toDraft(
  hours: readonly WeeklyHoursEntry[],
  createKey: (index: number) => string,
): WeekDraft {
  const periodsOn = (weekday: Weekday): Period[] =>
    hours
      .map((entry, index) => ({ ...entry, key: createKey(index) }))
      .filter((entry) => entry.weekday === weekday)
      .map(({ key, start, end }) => ({ key, start, end: end === END_OF_DAY ? MIDNIGHT : end }));
  return Object.fromEntries(
    WEEKDAYS.map((weekday) => [weekday, periodsOn(weekday)]),
  ) as unknown as WeekDraft; // fromEntries widens keys to string; WEEKDAYS covers every one
}

export function toWeeklyHours(draft: WeekDraft): WeeklyHoursEntry[] {
  return WEEKDAYS.flatMap((weekday) =>
    draft[weekday].map(({ start, end }) => ({
      weekday,
      start,
      end: end === MIDNIGHT ? END_OF_DAY : end,
    })),
  );
}

/** Gives every working day the hours of Monday. */
export function copyMondayToWorkingDays(
  draft: WeekDraft,
  createKey: (weekday: Weekday, index: number) => string,
): WeekDraft {
  const copies = WORKING_DAYS.map((weekday) => [
    weekday,
    weekday === 1
      ? draft[1]
      : draft[1].map((period, index) => ({ ...period, key: createKey(weekday, index) })),
  ]);
  return { ...draft, ...(Object.fromEntries(copies) as Partial<WeekDraft>) };
}
