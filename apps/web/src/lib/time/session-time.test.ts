import { describe, expect, it } from 'vitest';
import { describeSession } from './session-time';

const SESSION = { startsAt: '2027-07-05T18:15:00.000Z', endsAt: '2027-07-05T19:00:00.000Z' };
const spaces = (text: string) => text.replaceAll(/\s/g, ' ');

describe('describeSession', () => {
  it('shows the same session on each viewer’s own clock and calendar', () => {
    const india = describeSession(SESSION, { locale: 'en-IN', timeZone: 'Asia/Kolkata' });
    expect(india.date).toBe('Monday, 5 July 2027');
    expect(spaces(india.time)).toBe('11:45 pm – 12:30 am');
    expect(india.zone).toBe('India Standard Time');

    const london = describeSession(SESSION, { locale: 'en-IN', timeZone: 'Europe/London' });
    expect(spaces(london.time)).toBe('7:15 – 8:00 pm');
    expect(london.zone).toBe('British Summer Time');
  });

  it('names the city where the zone itself has no name', () => {
    const zone = describeSession(SESSION, { locale: 'en-IN', timeZone: 'Etc/GMT-4' });
    expect(zone.zone).toMatch(/^GMT-4 \(GMT\+0?4/);
  });

  it('crosses into the next day where the viewer is ahead', () => {
    const tokyo = describeSession(SESSION, { locale: 'en-IN', timeZone: 'Asia/Tokyo' });
    expect(tokyo.date).toBe('Tuesday, 6 July 2027');
  });
});
