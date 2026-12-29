/** A calendar day, on the viewer's clock, and the free start times that fall on it. */
export interface FreeDay {
  /** `2027-01-05` */
  readonly date: string;
  readonly starts: readonly Date[];
}

/** The times fetched at once. The edges are partial days for the viewer, wherever they are. */
export interface SlotWindow {
  readonly startsAt: Date;
  readonly endsAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Each page advances 30 days but fetches 31, so a day cut off on one page is whole on another. */
const PAGE_DAYS = 30;
const FETCHED_DAYS = 31;
/** The API offers sessions up to 90 days ahead. */
export const LAST_PAGE = 2;

export function windowOfPage(page: number, now: Date): SlotWindow {
  const startsAt = new Date(now.getTime() + page * PAGE_DAYS * DAY_MS);
  return { startsAt, endsAt: new Date(startsAt.getTime() + FETCHED_DAYS * DAY_MS) };
}

export function groupByDay(
  starts: readonly Date[],
  timeZone: string,
  { window, page }: { readonly window: SlotWindow; readonly page: number },
): FreeDay[] {
  const calendar = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  });
  const days = new Map<string, Date[]>();
  for (const start of starts) {
    const date = calendar.format(start);
    const day = days.get(date);
    if (day === undefined) {
      days.set(date, [start]);
    } else {
      day.push(start);
    }
  }
  if (page > 0) {
    days.delete(calendar.format(window.startsAt));
  }
  if (page < LAST_PAGE) {
    days.delete(calendar.format(window.endsAt));
  }
  return [...days].map(([date, dayStarts]) => ({ date, starts: dayStarts }));
}
