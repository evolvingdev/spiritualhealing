import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, localDate } from './calendar.js';
import { calculateStreak } from './streaks.js';

/** A Wednesday. */
const TODAY = '2027-01-06';

describe('calendar dates', () => {
  it('follow the user’s own midnight', () => {
    const instant = new Date('2027-01-05T18:30:00Z');
    expect(localDate(instant, 'Asia/Kolkata')).toBe('2027-01-06');
    expect(localDate(new Date(instant.getTime() - 1), 'Asia/Kolkata')).toBe('2027-01-05');
    expect(localDate(instant, 'America/New_York')).toBe('2027-01-05');
  });

  it('count across months, leap days and clock changes', () => {
    expect(addDays('2028-02-28', 2)).toBe('2028-03-01');
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2);
    expect(daysBetween('2027-01-06', '2027-01-01')).toBe(-5);
  });
});

describe('calculateStreak, daily', () => {
  const daily = (...dates: string[]) => calculateStreak(dates, 'daily', TODAY);

  it('counts days in a row up to today, whatever their order or repeats', () => {
    expect(daily('2027-01-06', '2027-01-04', '2027-01-05', '2027-01-05')).toEqual({
      current: 3,
      longest: 3,
    });
  });

  it('is still alive when only today is missing, and over after a whole missed day', () => {
    expect(daily('2027-01-04', '2027-01-05')).toEqual({ current: 2, longest: 2 });
    expect(daily('2027-01-03', '2027-01-04')).toEqual({ current: 0, longest: 2 });
  });

  it('remembers the longest streak', () => {
    expect(daily('2026-12-01', '2026-12-02', '2026-12-03', '2027-01-06')).toEqual({
      current: 1,
      longest: 3,
    });
  });

  it('is zero with no sessions', () => {
    expect(daily()).toEqual({ current: 0, longest: 0 });
  });
});

describe('calculateStreak, weekly', () => {
  const weekly = (...dates: string[]) => calculateStreak(dates, 'weekly', TODAY);

  it('counts weeks from Monday to Sunday, also across the new year', () => {
    // Sunday 27 December, then Monday 28 December: two different weeks, one day apart.
    expect(weekly('2026-12-27', '2026-12-28')).toEqual({ current: 2, longest: 2 });
    // Monday and Sunday of one week.
    expect(weekly('2026-12-28', '2027-01-03')).toEqual({ current: 1, longest: 1 });
    expect(weekly('2026-12-27', '2027-01-03', '2027-01-04')).toEqual({ current: 3, longest: 3 });
  });

  it('ends after a whole missed week', () => {
    expect(weekly('2026-12-27')).toEqual({ current: 0, longest: 1 });
  });
});
