import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { authUsers } from 'drizzle-orm/supabase';
import { appSchema } from './app-schema.js';
import { practitionerServices } from './practitioner-services.js';

export type BookingStatusValue =
  'pending_payment' | 'confirmed' | 'completed' | 'cancelled' | 'expired';
export type BookingPartyValue = 'client' | 'practitioner' | 'admin';

/** Added by hand in the migration: Drizzle cannot express exclusion constraints. */
export const NO_DOUBLE_BOOKING_CONSTRAINT = 'bookings_no_double_booking';

/**
 * One session with a practitioner, on the terms agreed when it was booked. Classification:
 * personal, and treated as sensitive, because who sees which practitioner can reveal beliefs or
 * wellbeing. Kept when either person's identity is erased, as a financial record, with the
 * reference to them set to null.
 */
export const bookings = appSchema.table(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clientId: uuid('client_id'),
    practitionerId: uuid('practitioner_id'),
    serviceId: uuid('service_id'),
    status: text('status').$type<BookingStatusValue>().notNull().default('pending_payment'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    /** `ends_at` plus the service's buffer: until then nothing else may start. */
    blockedUntil: timestamp('blocked_until', { withTimezone: true }).notNull(),
    /** Terms copied from the service: later changes to it never alter this booking. */
    serviceTitle: text('service_title').notNull(),
    priceMinor: bigint('price_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    refundCutoffMinutes: integer('refund_cutoff_minutes').notNull(),
    holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true }).notNull(),
    rescheduleCount: integer('reschedule_count').notNull().default(0),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledBy: text('cancelled_by').$type<BookingPartyValue>(),
    /** What the cancellation gives back, decided when it was cancelled. */
    refundMinor: bigint('refund_minor', { mode: 'number' }),
    /** Chosen by the client's app, so that a retried request never books twice. */
    idempotencyKey: uuid('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    foreignKey({
      name: 'bookings_client_id_fk',
      columns: [table.clientId],
      foreignColumns: [authUsers.id],
    }).onDelete('set null'),
    foreignKey({
      name: 'bookings_practitioner_id_fk',
      columns: [table.practitionerId],
      foreignColumns: [authUsers.id],
    }).onDelete('set null'),
    foreignKey({
      name: 'bookings_service_id_fk',
      columns: [table.serviceId],
      foreignColumns: [practitionerServices.id],
    }).onDelete('set null'),
    unique('bookings_client_id_idempotency_key_unique').on(table.clientId, table.idempotencyKey),
    index('bookings_client_id_starts_at_idx').on(table.clientId, table.startsAt, table.id),
    index('bookings_practitioner_id_starts_at_idx').on(
      table.practitionerId,
      table.startsAt,
      table.id,
    ),
    index('bookings_starts_at_idx').on(table.startsAt, table.id),
    check(
      'bookings_status_check',
      sql`${table.status} in ('pending_payment', 'confirmed', 'completed', 'cancelled', 'expired')`,
    ),
    check(
      'bookings_times_check',
      sql`${table.startsAt} < ${table.endsAt} and ${table.endsAt} <= ${table.blockedUntil}`,
    ),
    check('bookings_not_with_self_check', sql`${table.clientId} <> ${table.practitionerId}`),
    check(
      'bookings_money_check',
      sql`${table.priceMinor} > 0 and ${table.currency} = 'INR'
        and ${table.refundMinor} between 0 and ${table.priceMinor}`,
    ),
    check(
      'bookings_counters_check',
      sql`${table.rescheduleCount} between 0 and 1 and ${table.refundCutoffMinutes} >= 0`,
    ),
    check(
      'bookings_cancellation_check',
      sql`(${table.status} = 'cancelled') = (${table.cancelledAt} is not null)
        and (${table.status} = 'cancelled') = (${table.refundMinor} is not null)
        and (${table.status} = 'cancelled') = (${table.cancelledBy} is not null)
        and (${table.cancelledBy} is null or ${table.cancelledBy} in ('client', 'practitioner', 'admin'))`,
    ),
    check(
      'bookings_confirmation_check',
      sql`${table.status} not in ('confirmed', 'completed') or ${table.confirmedAt} is not null`,
    ),
  ],
);
