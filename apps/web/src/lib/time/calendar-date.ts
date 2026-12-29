/** A day on someone's own calendar, `YYYY-MM-DD`. Such texts sort and compare like the days. */
export type CalendarDateText = string;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;

export function todayIn(timeZone: string, now: Date = new Date()): CalendarDateText {
  return Temporal.Instant.fromEpochMilliseconds(now.getTime())
    .toZonedDateTimeISO(timeZone)
    .toPlainDate()
    .toString();
}

/** A date from the address bar, if it is a real one that has come already. */
export function parsePastDate(
  text: string | undefined,
  today: CalendarDateText,
): CalendarDateText | null {
  if (text === undefined || !DATE_PATTERN.test(text) || text > today) {
    return null;
  }
  try {
    return Temporal.PlainDate.from(text, { overflow: 'reject' }).toString();
  } catch {
    // Temporal signals an impossible date, such as 31 February, by throwing.
    return null;
  }
}

export interface Month {
  /** `YYYY-MM` */
  readonly name: string;
  readonly days: readonly CalendarDateText[];
  readonly previous: string;
  /** Null for the current month: nothing is known about the next one. */
  readonly next: string | null;
}

/** The month in `text`, or the one today is in. Never a month that has not begun. */
export function monthFrom(text: string | undefined, today: CalendarDateText): Month {
  const current = Temporal.PlainYearMonth.from(today.slice(0, 7));
  const month = parseMonth(text, current) ?? current;
  return {
    name: month.toString(),
    days: Array.from({ length: month.daysInMonth }, (_, index) =>
      month.toPlainDate({ day: index + 1 }).toString(),
    ),
    previous: month.subtract({ months: 1 }).toString(),
    next: month.equals(current) ? null : month.add({ months: 1 }).toString(),
  };
}

function parseMonth(
  text: string | undefined,
  current: Temporal.PlainYearMonth,
): Temporal.PlainYearMonth | null {
  if (text === undefined || !MONTH_PATTERN.test(text)) {
    return null;
  }
  try {
    const month = Temporal.PlainYearMonth.from(text, { overflow: 'reject' });
    return Temporal.PlainYearMonth.compare(month, current) > 0 ? null : month;
  } catch {
    return null;
  }
}

/** Writes a calendar date in words. It belongs to no time zone, so none may shift it. */
export function formatCalendarDate(
  date: CalendarDateText,
  locale: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'full' },
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}
