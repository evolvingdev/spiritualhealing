import { REMINDER_LEAD_MS, reminderTime, type ReminderKind } from '@spiritualhealing/domain';
import { z } from 'zod';
import type { JobDefinition } from '../infrastructure/jobs/job-definition.js';
import type { JobQueue } from '../infrastructure/jobs/job-queue.js';
import type { BookingRecord, BookingStore } from './booking-store.js';

const notificationKindSchema = z.enum([
  'confirmed',
  'rescheduled',
  'cancelled',
  'refund_processed',
  'reminder_day_before',
  'reminder_hour_before',
]);
const recipientSchema = z.enum(['client', 'practitioner']);

export type NotificationKind = z.infer<typeof notificationKindSchema>;
export type NotificationRecipient = z.infer<typeof recipientSchema>;

const BOTH_PARTIES: readonly NotificationRecipient[] = ['client', 'practitioner'];
const REMINDERS: readonly ReminderKind[] = ['reminder_day_before', 'reminder_hour_before'];

/**
 * One email about a booking to one person. Queued by bookings and payments, handled by
 * notifications. One job per recipient, so that a retry for one never repeats the other's.
 */
export const bookingNotificationJob: JobDefinition<{
  readonly bookingId: string;
  readonly kind: NotificationKind;
  readonly recipient: NotificationRecipient;
}> = {
  name: 'bookings.notify',
  payloadSchema: z.strictObject({
    bookingId: z.uuid(),
    kind: notificationKindSchema,
    recipient: recipientSchema,
  }),
};

/** Call inside the transaction that makes the news true. */
export async function queueNotification(
  jobs: JobQueue,
  store: BookingStore,
  { id: bookingId }: Pick<BookingRecord, 'id'>,
  kind: NotificationKind,
  {
    recipients = BOTH_PARTIES,
    startAfter,
  }: { readonly recipients?: readonly NotificationRecipient[]; readonly startAfter?: Date } = {},
): Promise<void> {
  for (const recipient of recipients) {
    await jobs.enqueue(
      store.executor,
      bookingNotificationJob,
      { bookingId, kind, recipient },
      startAfter === undefined ? {} : { startAfter },
    );
  }
}

/** Skips a reminder whose time has passed: the confirmation has only just been sent. */
export async function queueReminders(
  jobs: JobQueue,
  store: BookingStore,
  booking: Pick<BookingRecord, 'id' | 'startsAt'>,
  now: Date,
): Promise<void> {
  for (const kind of REMINDERS) {
    if (booking.startsAt.getTime() - now.getTime() > REMINDER_LEAD_MS[kind]) {
      const startAfter = reminderTime(booking.startsAt, kind);
      await queueNotification(jobs, store, booking, kind, { startAfter });
    }
  }
}
