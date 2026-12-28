import { DAY_MS, HOUR_MS, MINUTE_MS } from '../time.js';

/** How long before a session each reminder goes out. */
export const REMINDER_LEAD_MS = {
  reminder_day_before: DAY_MS,
  reminder_hour_before: HOUR_MS,
} as const;

export type ReminderKind = keyof typeof REMINDER_LEAD_MS;

/** A reminder this late would confuse more than help. */
const REMINDER_TOLERANCE_MS = 30 * MINUTE_MS;

export function reminderTime(startsAt: Date, kind: ReminderKind): Date {
  return new Date(startsAt.getTime() - REMINDER_LEAD_MS[kind]);
}

/**
 * Whether a reminder still makes sense now. A session that was moved leaves its old reminders
 * behind: they find themselves far from the right time and are dropped.
 */
export function isReminderDue(startsAt: Date, kind: ReminderKind, now: Date): boolean {
  const lateByMs = now.getTime() - reminderTime(startsAt, kind).getTime();
  return lateByMs >= -MINUTE_MS && lateByMs <= REMINDER_TOLERANCE_MS;
}
