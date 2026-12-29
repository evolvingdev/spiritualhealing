import { nameTimeZone } from '@/lib/time/session-time';
import { groupByDay, type FreeDay, type SlotWindow } from './free-days';

export interface TimeLabel {
  /** ISO instant: what a link carries. */
  readonly start: string;
  /** "5:00 pm" */
  readonly label: string;
}

export interface DayLabels {
  readonly date: string;
  /** "Tue" */
  readonly weekday: string;
  /** "5 Jan" */
  readonly dayAndMonth: string;
}

export interface DayTimes {
  /** "Tuesday, 5 January" */
  readonly title: string;
  readonly times: readonly TimeLabel[];
}

/** Free times in words, on the clock of one zone. */
export interface SlotLabels {
  readonly timeZone: string;
  readonly zoneName: string;
  readonly days: readonly DayLabels[];
  /** The times of the first day, which is the one shown first. Null when there is none. */
  readonly firstDay: DayTimes | null;
}

export interface SlotContext {
  readonly locale: string;
  readonly timeZone: string;
  readonly window: SlotWindow;
  readonly page: number;
}

/**
 * Written on the server for the zone the visitor most likely lives in, and in the browser if they
 * live elsewhere. The two may word a date differently, so the browser never re-writes labels it
 * was given: it uses them as they are, or replaces them all.
 */
export function labelSlots(starts: readonly number[], context: SlotContext): SlotLabels {
  const { locale, timeZone } = context;
  const days = daysOf(starts, context);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone });
  const dayAndMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone });
  const firstDay = days[0];
  return {
    timeZone,
    zoneName: nameTimeZone(firstDay?.starts[0] ?? context.window.startsAt, { locale, timeZone }),
    days: days.flatMap(({ date, starts: [first] }) =>
      first === undefined
        ? []
        : [{ date, weekday: weekday.format(first), dayAndMonth: dayAndMonth.format(first) }],
    ),
    firstDay: firstDay === undefined ? null : labelTimes(firstDay, context),
  };
}

/** The times of one day. Null if nothing is free on it. */
export function labelDay(
  date: string,
  starts: readonly number[],
  context: SlotContext,
): DayTimes | null {
  const day = daysOf(starts, context).find((candidate) => candidate.date === date);
  return day === undefined ? null : labelTimes(day, context);
}

function daysOf(starts: readonly number[], { timeZone, window, page }: SlotContext): FreeDay[] {
  return groupByDay(
    starts.map((start) => new Date(start)),
    timeZone,
    { window, page },
  );
}

function labelTimes(
  { starts }: FreeDay,
  { locale, timeZone }: Pick<SlotContext, 'locale' | 'timeZone'>,
): DayTimes {
  const title = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  });
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone });
  const [first] = starts;
  return {
    title: first === undefined ? '' : title.format(first),
    times: starts.map((start) => ({ start: start.toISOString(), label: time.format(start) })),
  };
}
