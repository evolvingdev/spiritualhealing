/** A half-open span of time, `[startsAt, endsAt)`: one that ends at noon does not touch one that starts then. */
export interface Interval {
  readonly startsAt: Date;
  readonly endsAt: Date;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

/** Sorts and joins intervals that overlap or touch, dropping any that are empty. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals
    .filter(({ startsAt, endsAt }) => startsAt < endsAt)
    .toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last === undefined || interval.startsAt > last.endsAt) {
      merged.push(interval);
    } else if (interval.endsAt > last.endsAt) {
      merged[merged.length - 1] = { startsAt: last.startsAt, endsAt: interval.endsAt };
    }
  }
  return merged;
}
