import { describe, expect, it } from 'vitest';
import { isReminderDue, reminderTime } from './reminders.js';

const STARTS_AT = new Date('2027-01-10T10:00:00Z');
const at = (iso: string) => new Date(iso);

describe('reminders', () => {
  it('go out a day and an hour before', () => {
    expect(reminderTime(STARTS_AT, 'reminder_day_before')).toEqual(at('2027-01-09T10:00:00Z'));
    expect(reminderTime(STARTS_AT, 'reminder_hour_before')).toEqual(at('2027-01-10T09:00:00Z'));
  });

  it.each([
    ['on time', '2027-01-10T09:00:00Z', true],
    ['a few seconds early, by another clock', '2027-01-10T08:59:30Z', true],
    ['half an hour late', '2027-01-10T09:30:00Z', true],
    ['later than that', '2027-01-10T09:30:01Z', false],
    ['far too early, for a session that was moved', '2027-01-09T09:00:00Z', false],
    ['after the session', '2027-01-10T11:00:00Z', false],
  ])('decides for a job that runs %s', (_case, now, isDue) => {
    expect(isReminderDue(STARTS_AT, 'reminder_hour_before', at(now))).toBe(isDue);
  });
});
