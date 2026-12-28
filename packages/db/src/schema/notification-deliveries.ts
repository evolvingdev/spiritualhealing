import { sql } from 'drizzle-orm';
import { bigint, check, index, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { appSchema } from './app-schema.js';
import { bookings } from './bookings.js';

/**
 * Which emails about a booking were sent, so that a retried job does not send one twice. Holds no
 * address and no text. Classification: personal. Deleted after 90 days.
 */
export const notificationDeliveries = appSchema.table(
  'notification_deliveries',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    recipient: text('recipient').$type<'client' | 'practitioner'>().notNull(),
    /** The start it announced: a session that moves is announced and reminded of again. */
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('notification_deliveries_once').on(
      table.bookingId,
      table.kind,
      table.recipient,
      table.startsAt,
    ),
    index('notification_deliveries_sent_at_idx').on(table.sentAt),
    check(
      'notification_deliveries_recipient_check',
      sql`${table.recipient} in ('client', 'practitioner')`,
    ),
  ],
);
