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
import { bookings } from './bookings.js';

export type PaymentStatusValue = 'created' | 'captured' | 'refund_pending' | 'refunded';
export type RefundStatusValue = 'pending' | 'processed' | 'failed';
export type LedgerEntryKind = 'charge' | 'refund' | 'earning' | 'payout';

/**
 * The payment for a booking: one each, however many attempts the client makes at Razorpay.
 * Holds Razorpay's IDs only, never card or UPI details. Classification: personal. Kept as a
 * financial record; it identifies nobody once the booking's references are erased.
 */
export const payments = appSchema.table(
  'payments',
  {
    /** Also the order's `receipt` at Razorpay, which makes creating the order idempotent. */
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .unique('payments_booking_id_unique')
      .references(() => bookings.id, { onDelete: 'restrict' }),
    receiptNumber: bigint('receipt_number', { mode: 'number' }).generatedAlwaysAsIdentity(),
    status: text('status').$type<PaymentStatusValue>().notNull().default('created'),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    /** Part of `amount_minor`. Always 0 until GST applies (ADR 0024). */
    taxMinor: bigint('tax_minor', { mode: 'number' }).notNull().default(0),
    currency: text('currency').notNull(),
    /** Our share, in basis points, as configured when the client paid. */
    commissionBps: integer('commission_bps').notNull(),
    providerOrderId: text('provider_order_id').unique('payments_provider_order_id_unique'),
    providerPaymentId: text('provider_payment_id').unique('payments_provider_payment_id_unique'),
    capturedAt: timestamp('captured_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('payments_status_created_at_idx').on(table.status, table.createdAt),
    check(
      'payments_status_check',
      sql`${table.status} in ('created', 'captured', 'refund_pending', 'refunded')`,
    ),
    check(
      'payments_money_check',
      sql`${table.amountMinor} > 0 and ${table.currency} = 'INR'
        and ${table.taxMinor} between 0 and ${table.amountMinor}
        and ${table.commissionBps} between 0 and 10000`,
    ),
    check(
      'payments_captured_check',
      sql`${table.status} = 'created'
        or (${table.providerPaymentId} is not null and ${table.capturedAt} is not null)`,
    ),
  ],
);

/** Money going back to a client. At most one per payment. Classification: personal. */
export const refunds = appSchema.table(
  'refunds',
  {
    /** Also Razorpay's idempotency key and receipt, so a retry never refunds twice. */
    id: uuid('id').primaryKey().defaultRandom(),
    paymentId: uuid('payment_id')
      .notNull()
      .unique('refunds_payment_id_unique')
      .references(() => payments.id, { onDelete: 'restrict' }),
    status: text('status').$type<RefundStatusValue>().notNull().default('pending'),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    providerRefundId: text('provider_refund_id').unique('refunds_provider_refund_id_unique'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('refunds_status_created_at_idx').on(table.status, table.createdAt),
    check('refunds_status_check', sql`${table.status} in ('pending', 'processed', 'failed')`),
    check('refunds_money_check', sql`${table.amountMinor} > 0 and ${table.currency} = 'INR'`),
    check(
      'refunds_processed_check',
      sql`(${table.status} = 'processed') = (${table.processedAt} is not null)`,
    ),
  ],
);

/** One bank transfer can be recorded only once, even by a new request. */
export const PAYOUT_BANK_REFERENCE_CONSTRAINT = 'payouts_practitioner_id_bank_reference_unique';

/** A bank transfer an admin made to a practitioner, recorded afterwards. Append-only. Personal. */
export const payouts = appSchema.table(
  'payouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    practitionerId: uuid('practitioner_id').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    /** The bank's own reference (UTR), so the transfer can be found again. */
    bankReference: text('bank_reference').notNull(),
    recordedBy: uuid('recorded_by').references(() => authUsers.id, { onDelete: 'set null' }),
    idempotencyKey: uuid('idempotency_key').notNull().unique('payouts_idempotency_key_unique'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique(PAYOUT_BANK_REFERENCE_CONSTRAINT).on(table.practitionerId, table.bankReference),
    check('payouts_money_check', sql`${table.amountMinor} > 0 and ${table.currency} = 'INR'`),
    check('payouts_bank_reference_check', sql`${table.bankReference} ~ '^[A-Za-z0-9-]{4,40}$'`),
  ],
);

/**
 * Every movement of money, once each: append-only, the API's role can neither change nor delete
 * it. Exactly one reference is set, and each is unique, so nothing can be entered twice.
 * Classification: personal.
 */
export const ledgerEntries = appSchema.table(
  'ledger_entries',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    kind: text('kind').$type<LedgerEntryKind>().notNull(),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    /** Set for earnings and payouts: whose balance they change. */
    practitionerId: uuid('practitioner_id').references(() => authUsers.id, {
      onDelete: 'set null',
    }),
    paymentId: uuid('payment_id').unique('ledger_entries_payment_id_unique'),
    refundId: uuid('refund_id').unique('ledger_entries_refund_id_unique'),
    /** The booking an earning is for. */
    bookingId: uuid('booking_id').unique('ledger_entries_booking_id_unique'),
    payoutId: uuid('payout_id').unique('ledger_entries_payout_id_unique'),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'ledger_entries_payment_id_fk',
      columns: [table.paymentId],
      foreignColumns: [payments.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'ledger_entries_refund_id_fk',
      columns: [table.refundId],
      foreignColumns: [refunds.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'ledger_entries_booking_id_fk',
      columns: [table.bookingId],
      foreignColumns: [bookings.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'ledger_entries_payout_id_fk',
      columns: [table.payoutId],
      foreignColumns: [payouts.id],
    }).onDelete('restrict'),
    index('ledger_entries_practitioner_id_id_idx').on(table.practitionerId, table.id),
    check(
      'ledger_entries_money_check',
      sql`${table.amountMinor} >= 0 and ${table.currency} = 'INR'`,
    ),
    check(
      'ledger_entries_reference_check',
      sql`num_nonnulls(${table.paymentId}, ${table.refundId}, ${table.bookingId}, ${table.payoutId}) = 1
        and case ${table.kind}
          when 'charge' then ${table.paymentId} is not null
          when 'refund' then ${table.refundId} is not null
          when 'earning' then ${table.bookingId} is not null
          when 'payout' then ${table.payoutId} is not null
          else false
        end`,
    ),
  ],
);

/** Razorpay events already accepted, by their unique ID, so a repeat is ignored. No payload is kept. */
export const paymentWebhookEvents = appSchema.table(
  'payment_webhook_events',
  {
    eventId: text('event_id').primaryKey(),
    eventType: text('event_type').notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('payment_webhook_events_received_at_idx').on(table.receivedAt),
    check(
      'payment_webhook_events_length_check',
      sql`char_length(${table.eventId}) between 1 and 100 and char_length(${table.eventType}) between 1 and 100`,
    ),
  ],
);
