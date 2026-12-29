import { describe, expect, it } from 'vitest';
import { groupByDay, LAST_PAGE, windowOfPage } from './free-days';

const HOUR_MS = 60 * 60 * 1000;
const NOW = new Date('2027-01-04T10:20:00Z');

/** A start every hour of the window, as if the practitioner never slept. */
function everyHour(page: number): Date[] {
  const { startsAt, endsAt } = windowOfPage(page, NOW);
  const first = Math.ceil(startsAt.getTime() / HOUR_MS) * HOUR_MS;
  const starts: Date[] = [];
  for (let at = first; at < endsAt.getTime(); at += HOUR_MS) {
    starts.push(new Date(at));
  }
  return starts;
}

describe('groupByDay', () => {
  it('puts a late evening on the viewer’s own day', () => {
    const start = new Date('2027-01-05T19:00:00Z');
    const options = { window: windowOfPage(0, NOW), page: 0 };
    expect(groupByDay([start], 'Asia/Kolkata', options)[0]?.date).toBe('2027-01-06');
    expect(groupByDay([start], 'Europe/London', options)[0]?.date).toBe('2027-01-05');
  });

  it.each(['Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Auckland', 'UTC'])(
    'shows every day once and whole across the pages, in %s',
    (timeZone) => {
      const pages = Array.from({ length: LAST_PAGE + 1 }, (_, page) =>
        groupByDay(everyHour(page), timeZone, { window: windowOfPage(page, NOW), page }),
      );
      const days = pages.flat();
      const dates = days.map(({ date }) => date);
      expect(new Set(dates).size).toBe(dates.length);
      expect(dates).toEqual([...dates].sort());
      // Today and the very last day are cut short by the clock, not by paging.
      const whole = days.slice(1, -1).map(({ starts }) => starts.length);
      expect(Math.min(...whole)).toBeGreaterThanOrEqual(23);
      expect(dates.length).toBeGreaterThanOrEqual(90);
    },
  );
});
