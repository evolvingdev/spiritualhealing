import {
  bookings,
  ledgerEntries,
  payments,
  paymentWebhookEvents,
  refunds,
  type Database,
  type DatabaseTransaction,
} from '@spiritualhealing/db';
import {
  parseBookingId,
  parsePaymentId,
  type BookingId,
  type PaymentId,
} from '@spiritualhealing/domain';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, notExists, or, sql } from 'drizzle-orm';
import type { BookingRecord } from '../bookings/booking-store.js';

type StoredPayment = typeof payments.$inferSelect;

export type PaymentRecord = Omit<StoredPayment, 'id' | 'bookingId'> & {
  readonly id: PaymentId;
  readonly bookingId: BookingId;
};

export type RefundRecord = typeof refunds.$inferSelect;

export type NewLedgerEntry = Pick<
  typeof ledgerEntries.$inferInsert,
  | 'kind'
  | 'amountMinor'
  | 'currency'
  | 'practitionerId'
  | 'paymentId'
  | 'refundId'
  | 'bookingId'
  | 'payoutId'
>;

export interface ProviderReference {
  readonly orderId: string | undefined;
  readonly paymentId: string | undefined;
}

/** Payment, refund and ledger queries on the database or an open transaction. */
export class PaymentStore {
  constructor(private readonly executor: Database | DatabaseTransaction) {}

  async find(paymentId: PaymentId): Promise<PaymentRecord | null> {
    const rows = await this.executor.select().from(payments).where(eq(payments.id, paymentId));
    return toRecord(rows[0]);
  }

  async findForBooking(bookingId: BookingId): Promise<PaymentRecord | null> {
    const rows = await this.executor
      .select()
      .from(payments)
      .where(eq(payments.bookingId, bookingId));
    return toRecord(rows[0]);
  }

  async findByProviderReference(reference: ProviderReference): Promise<PaymentRecord | null> {
    const conditions = [
      ...(reference.orderId === undefined ? [] : [eq(payments.providerOrderId, reference.orderId)]),
      ...(reference.paymentId === undefined
        ? []
        : [eq(payments.providerPaymentId, reference.paymentId)]),
    ];
    if (conditions.length === 0) {
      return null;
    }
    const rows = await this.executor
      .select()
      .from(payments)
      .where(or(...conditions));
    return toRecord(rows[0]);
  }

  /** Lock the booking first, always in that order, so that transactions cannot deadlock. */
  async lockForBooking(bookingId: BookingId): Promise<PaymentRecord | null> {
    const rows = await this.executor
      .select()
      .from(payments)
      .where(eq(payments.bookingId, bookingId))
      .for('update');
    return toRecord(rows[0]);
  }

  /** The booking's one payment, created on first use with the commission that applies now. */
  async open(booking: BookingRecord, commissionBps: number): Promise<PaymentRecord> {
    await this.executor
      .insert(payments)
      .values({
        bookingId: booking.id,
        amountMinor: booking.priceMinor,
        currency: booking.currency,
        commissionBps,
      })
      .onConflictDoNothing({ target: payments.bookingId });
    const payment = await this.findForBooking(booking.id);
    if (payment === null) {
      throw new Error('Opening a payment returned no row');
    }
    return payment;
  }

  /** False when the payment already had its order. */
  async attachOrder(paymentId: PaymentId, orderId: string, now: Date): Promise<boolean> {
    const updated = await this.executor
      .update(payments)
      .set({ providerOrderId: orderId, updatedAt: now })
      .where(and(eq(payments.id, paymentId), isNull(payments.providerOrderId)))
      .returning({ id: payments.id });
    return updated.length > 0;
  }

  async update(
    paymentId: PaymentId,
    changes: Partial<Pick<StoredPayment, 'status' | 'providerPaymentId' | 'capturedAt'>>,
    now: Date,
  ): Promise<void> {
    await this.executor
      .update(payments)
      .set({ ...changes, updatedAt: now })
      .where(eq(payments.id, paymentId));
  }

  async findRefund(paymentId: PaymentId): Promise<RefundRecord | null> {
    const rows = await this.executor.select().from(refunds).where(eq(refunds.paymentId, paymentId));
    return rows[0] ?? null;
  }

  /** The payment's one refund, created on first use. */
  async openRefund(payment: PaymentRecord, amountMinor: number): Promise<RefundRecord> {
    await this.executor
      .insert(refunds)
      .values({ paymentId: payment.id, amountMinor, currency: payment.currency })
      .onConflictDoNothing({ target: refunds.paymentId });
    const refund = await this.findRefund(payment.id);
    if (refund === null) {
      throw new Error('Opening a refund returned no row');
    }
    return refund;
  }

  async updateRefund(
    refundId: string,
    changes: Partial<Pick<RefundRecord, 'status' | 'providerRefundId' | 'processedAt'>>,
    now: Date,
  ): Promise<void> {
    await this.executor
      .update(refunds)
      .set({ ...changes, updatedAt: now })
      .where(eq(refunds.id, refundId));
  }

  /** Idempotent: each movement of money has a unique reference. */
  async addLedgerEntry(entry: NewLedgerEntry): Promise<void> {
    await this.executor.insert(ledgerEntries).values(entry).onConflictDoNothing();
  }

  /** False when this event was already accepted. */
  async acceptWebhookEvent(eventId: string, eventType: string): Promise<boolean> {
    const inserted = await this.executor
      .insert(paymentWebhookEvents)
      .values({ eventId, eventType })
      .onConflictDoNothing()
      .returning({ eventId: paymentWebhookEvents.eventId });
    return inserted.length > 0;
  }

  /** Orders nobody has told us the outcome of, oldest first. */
  async listUnpaid(since: Date, limit: number): Promise<PaymentRecord[]> {
    const rows = await this.executor
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.status, 'created'),
          isNotNull(payments.providerOrderId),
          gt(payments.createdAt, since),
        ),
      )
      .orderBy(asc(payments.createdAt))
      .limit(limit);
    return rows.flatMap((row) => toRecord(row) ?? []);
  }

  /** Money that is owed back, whether or not returning it was ever started. */
  async listRefundsOwed(limit: number): Promise<BookingId[]> {
    const rows = await this.executor
      .select({ bookingId: payments.bookingId })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .where(
        or(
          eq(payments.status, 'refund_pending'),
          and(
            eq(payments.status, 'captured'),
            inArray(bookings.status, ['cancelled', 'expired']),
            or(isNull(bookings.confirmedAt), gt(bookings.refundMinor, 0)),
          ),
        ),
      )
      .orderBy(asc(payments.createdAt))
      .limit(limit);
    return rows.flatMap(({ bookingId }) => parseBookingId(bookingId) ?? []);
  }

  /** Sessions that ended before `endedBefore`, whose practitioner has still not been credited. */
  async listUnsettled(endedBefore: Date, limit: number): Promise<BookingId[]> {
    const earning = this.executor
      .select({ one: sql`1` })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.bookingId, bookings.id));
    const rows = await this.executor
      .select({ id: bookings.id })
      .from(bookings)
      .innerJoin(payments, eq(payments.bookingId, bookings.id))
      .where(
        and(
          eq(payments.status, 'captured'),
          isNotNull(bookings.confirmedAt),
          isNotNull(bookings.practitionerId),
          or(
            eq(bookings.status, 'confirmed'),
            and(eq(bookings.status, 'cancelled'), eq(bookings.refundMinor, 0)),
          ),
          lt(bookings.endsAt, endedBefore),
          notExists(earning),
        ),
      )
      .orderBy(asc(bookings.endsAt))
      .limit(limit);
    return rows.flatMap(({ id }) => parseBookingId(id) ?? []);
  }
}

function toRecord(row: StoredPayment | undefined): PaymentRecord | null {
  if (row === undefined) {
    return null;
  }
  const id = parsePaymentId(row.id);
  const bookingId = parseBookingId(row.bookingId);
  if (id === null || bookingId === null) {
    throw new Error('A stored payment has an ID that is not a UUID');
  }
  return { ...row, id, bookingId };
}
