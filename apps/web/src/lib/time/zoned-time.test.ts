import { describe, expect, it } from 'vitest';
import { zonedInstant } from './zoned-time';

describe('zonedInstant', () => {
  it('reads the time on the clocks of the given zone', () => {
    expect(zonedInstant('2027-01-05T09:30', 'Asia/Kolkata')).toBe('2027-01-05T04:00:00Z');
    expect(zonedInstant('2027-07-05T09:30', 'Europe/London')).toBe('2027-07-05T08:30:00Z');
  });

  it('copes with the hours a clock change skips or repeats', () => {
    expect(zonedInstant('2027-03-28T01:30', 'Europe/London')).toBe('2027-03-28T01:30:00Z');
    expect(zonedInstant('2027-10-31T01:30', 'Europe/London')).toBe('2027-10-31T00:30:00Z');
  });

  it.each(['', 'tomorrow', '2027-02-31T10:00', '2027-01-05', '2027-01-05T09:30:00Z'])(
    'refuses "%s"',
    (text) => {
      expect(zonedInstant(text, 'Asia/Kolkata')).toBeNull();
    },
  );
});
