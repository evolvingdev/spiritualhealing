'use server';

import {
  clientBookingSchema,
  paymentCheckoutSchema,
  verifyPaymentRequestSchema,
  type ClientBooking,
  type PaymentCheckout,
} from '@spiritualhealing/shared';
import { z } from 'zod';
import { queryApi, type ApiResult } from '@/lib/api/api-client';
import { errorKeyForApiFailure, type ErrorKey } from '@/lib/forms/action-state';

const bookingIdSchema = z.uuid();

export type PaymentStep<T> =
  { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: ErrorKey };

function toStep<T>(result: ApiResult<T>): PaymentStep<T> {
  return result.ok ? result : { ok: false, error: errorKeyForApiFailure(result) };
}

const INVALID: PaymentStep<never> = { ok: false, error: 'internal_error' };

/** Asking again returns the same order, so trying twice never means paying twice. */
export async function startPayment(bookingId: string): Promise<PaymentStep<PaymentCheckout>> {
  const id = bookingIdSchema.safeParse(bookingId);
  return id.success
    ? toStep(
        await queryApi({
          method: 'POST',
          path: `/bookings/${id.data}/payment`,
          responseSchema: paymentCheckoutSchema,
        }),
      )
    : INVALID;
}

export type BookingOutcome = Pick<ClientBooking, 'status'>;

/**
 * Hands the checkout's result to our API, which checks the signature and asks Razorpay itself.
 * What the browser says is never taken as proof of payment.
 */
export async function verifyPayment(
  bookingId: string,
  response: unknown,
): Promise<PaymentStep<BookingOutcome>> {
  const id = bookingIdSchema.safeParse(bookingId);
  const body = verifyPaymentRequestSchema.safeParse(response);
  if (!id.success || !body.success) {
    return { ok: false, error: 'payment_verification_failed' };
  }
  return toOutcome(
    await queryApi({
      method: 'POST',
      path: `/bookings/${id.data}/payment/verify`,
      body: body.data,
      responseSchema: clientBookingSchema,
    }),
  );
}

/** For a payment Razorpay has not settled yet: how the booking stands now. */
export async function readOutcome(bookingId: string): Promise<PaymentStep<BookingOutcome>> {
  const id = bookingIdSchema.safeParse(bookingId);
  return id.success
    ? toOutcome(
        await queryApi({
          method: 'GET',
          path: `/bookings/${id.data}`,
          responseSchema: clientBookingSchema,
        }),
      )
    : INVALID;
}

function toOutcome(result: ApiResult<ClientBooking>): PaymentStep<BookingOutcome> {
  const step = toStep(result);
  return step.ok ? { ok: true, data: { status: step.data.status } } : step;
}
