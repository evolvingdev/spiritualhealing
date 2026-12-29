/** Shown until a person has chosen their own time zone (ADR 0015). */
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

export interface SessionTime {
  /** "Tuesday, 5 January 2027" */
  readonly date: string;
  /** "5:00 – 5:45 pm" */
  readonly time: string;
  /** "India Standard Time": always shown beside a time, so nobody has to guess. */
  readonly zone: string;
}

export interface Session {
  readonly startsAt: string | Date;
  readonly endsAt: string | Date;
}

interface Viewer {
  readonly locale: string;
  readonly timeZone: string;
}

/** Describes a session on the clocks of `timeZone`. Works on the server and in the browser. */
export function describeSession({ startsAt, endsAt }: Session, viewer: Viewer): SessionTime {
  const { locale, timeZone } = viewer;
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone });
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone });
  return {
    date: date.format(start),
    // Across midnight, `formatRange` would repeat both dates; the date is shown already.
    time:
      date.format(start) === date.format(end)
        ? time.formatRange(start, end)
        : `${time.format(start)} – ${time.format(end)}`,
    zone: nameTimeZone(start, viewer),
  };
}

/**
 * The zone's name on that date: London is in "British Summer Time" for half of the year. Browsers
 * do not know every name in every language; then the city says more than "GMT+00:00" alone.
 */
export function nameTimeZone(at: Date, { locale, timeZone }: Viewer): string {
  const parts = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'long' }).formatToParts(
    at,
  );
  const name = parts.find(({ type }) => type === 'timeZoneName')?.value ?? timeZone;
  return /^(GMT|UTC)/.test(name) ? `${cityOf(timeZone)} (${name})` : name;
}

function cityOf(timeZone: string): string {
  return (timeZone.split('/').at(-1) ?? timeZone).replaceAll('_', ' ');
}
