import type { BookingStatus } from '../bookings/booking-rules.js';
import { DAY_MS } from '../time.js';

/** How long after a session its money becomes the practitioner's: time to report a no-show. */
export const SETTLEMENT_DELAY_MS = DAY_MS;

const BASIS_POINTS = 10_000;

export interface PaymentSplit {
  readonly commissionMinor: number;
  readonly earningMinor: number;
}

/** Whole paise: the commission is rounded, and the practitioner gets exactly the rest. */
export function splitPayment(amountMinor: number, commissionBps: number): PaymentSplit {
  const commissionMinor = Math.round((amountMinor * commissionBps) / BASIS_POINTS);
  return { commissionMinor, earningMinor: amountMinor - commissionMinor };
}

/** A payment as the provider reports it. */
export interface ProviderPayment {
  readonly id: string;
  readonly orderId: string | null;
  readonly amountMinor: number;
  readonly currency: string;
  readonly status: string;
}

export interface ExpectedPayment {
  readonly orderId: string;
  readonly amountMinor: number;
  readonly currency: string;
}

/** The money has reached us at some point. A payment refunded since was captured first. */
const RECEIVED_STATUSES: ReadonlySet<string> = new Set(['captured', 'refunded']);

/** Given back at the provider. Only a payment we still hold may confirm a booking. */
export function isReturned({ status }: ProviderPayment): boolean {
  return status === 'refunded';
}

/** The payment that settles an order. The order, the amount and the currency must all match ours. */
export function findReceivedPayment(
  payments: readonly ProviderPayment[],
  expected: ExpectedPayment,
): ProviderPayment | null {
  return (
    payments.find(
      ({ orderId, amountMinor, currency, status }) =>
        RECEIVED_STATUSES.has(status) &&
        orderId === expected.orderId &&
        amountMinor === expected.amountMinor &&
        currency === expected.currency,
    ) ?? null
  );
}

export interface PaidBooking {
  readonly status: BookingStatus;
  readonly confirmedAt: Date | null;
  readonly refundMinor: number | null;
}

/**
 * What must go back to the client. Money for a booking that was never confirmed (it arrived after
 * the slot was released) goes back in full; otherwise the cancellation decided the amount.
 */
export function refundOwed(booking: PaidBooking, paidMinor: number): number {
  if (booking.confirmedAt === null) {
    return booking.status === 'pending_payment' ? 0 : paidMinor;
  }
  return booking.status === 'cancelled' ? (booking.refundMinor ?? 0) : 0;
}

/** Practitioners earn for sessions held, and for those the client cancelled too late (ADR 0024). */
export function isEarnedByPractitioner({ status, confirmedAt, refundMinor }: PaidBooking): boolean {
  return (
    confirmedAt !== null &&
    (status === 'confirmed' ||
      status === 'completed' ||
      (status === 'cancelled' && refundMinor === 0))
  );
}
