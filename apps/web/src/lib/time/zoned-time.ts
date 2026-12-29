/** What a `datetime-local` input sends: a wall-clock time with no zone. */
const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * The instant at which clocks in `timeZone` show `localDateTime`. Null if it is not a date and
 * time. A time skipped by a clock change moves forward; one that happens twice means the first.
 */
export function zonedInstant(localDateTime: string, timeZone: string): string | null {
  if (!LOCAL_DATE_TIME_PATTERN.test(localDateTime)) {
    return null;
  }
  try {
    return Temporal.PlainDateTime.from(localDateTime, { overflow: 'reject' })
      .toZonedDateTime(timeZone, { disambiguation: 'compatible' })
      .toInstant()
      .toString();
  } catch {
    // Temporal signals an impossible date, such as 31 February, by throwing.
    return null;
  }
}
