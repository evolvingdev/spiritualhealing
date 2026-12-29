import { describe, expect, it } from 'vitest';
import { formatCalendarDate, monthFrom, parsePastDate, todayIn } from './calendar-date';

const TODAY = '2027-01-05';

describe('todayIn', () => {
  it('depends on where the person is', () => {
    const now = new Date('2027-01-04T20:00:00Z');
    expect(todayIn('Asia/Kolkata', now)).toBe('2027-01-05');
    expect(todayIn('Europe/London', now)).toBe('2027-01-04');
  });
});

describe('parsePastDate', () => {
  it('accepts today and earlier', () => {
    expect(parsePastDate(TODAY, TODAY)).toBe(TODAY);
    expect(parsePastDate('2024-02-29', TODAY)).toBe('2024-02-29');
  });

  it.each([undefined, '', '2027-01-06', '2026-02-30', '2026-1-1', 'yesterday', '2026-01-01T00:00'])(
    'refuses %s',
    (text) => {
      expect(parsePastDate(text, TODAY)).toBeNull();
    },
  );
});

describe('monthFrom', () => {
  it('begins with the current month, which has nothing after it', () => {
    const month = monthFrom(undefined, TODAY);
    expect(month).toMatchObject({ name: '2027-01', previous: '2026-12', next: null });
    expect(month.days).toHaveLength(31);
  });

  it('knows the length of a past month', () => {
    const february = monthFrom('2024-02', TODAY);
    expect(february.days.at(-1)).toBe('2024-02-29');
    expect(february.next).toBe('2024-03');
  });

  it.each(['2027-02', '2027-13', 'x'])('falls back to the current month for %s', (text) => {
    expect(monthFrom(text, TODAY).name).toBe('2027-01');
  });
});

describe('formatCalendarDate', () => {
  it('never moves the day, wherever the server or the reader is', () => {
    expect(formatCalendarDate(TODAY, 'en-IN')).toBe('Tuesday, 5 January 2027');
  });
});
