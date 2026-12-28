import { z } from 'zod';
import { pageSizeSchema } from '../pagination/cursor-page.schema.js';

const currencySchema = z.literal('INR');
const PROVIDER_ID_PATTERN = /^[a-z]+_[A-Za-z0-9]{6,40}$/;
const SIGNATURE_PATTERN = /^[0-9a-f]{64}$/;
const MAX_LEDGER_CURSOR_DIGITS = 15;

/** What the browser needs to open Razorpay's checkout. The amount is set by the server, on the order. */
export const paymentCheckoutSchema = z.strictObject({
  provider: z.literal('razorpay'),
  /** Razorpay's public key ID. */
  keyId: z.string(),
  orderId: z.string(),
  amountMinor: z.number().int(),
  currency: currencySchema,
  /** Pay before this, or the slot is released and a later payment is refunded. */
  payBefore: z.iso.datetime(),
});

export type PaymentCheckout = z.infer<typeof paymentCheckoutSchema>;

/** Body of `POST /api/v1/bookings/:id/payment/verify`: what the checkout hands back. */
export const verifyPaymentRequestSchema = z.strictObject({
  razorpayPaymentId: z.string().regex(PROVIDER_ID_PATTERN),
  razorpaySignature: z.string().regex(SIGNATURE_PATTERN),
});

export type VerifyPaymentRequest = z.infer<typeof verifyPaymentRequestSchema>;

export const receiptSchema = z.strictObject({
  receiptNumber: z.string(),
  bookingId: z.uuid(),
  issuedAt: z.iso.datetime(),
  serviceTitle: z.string(),
  practitionerName: z.string().nullable(),
  sessionStartsAt: z.iso.datetime(),
  amountMinor: z.number().int(),
  /** Included in the amount. 0 while no GST is charged. */
  taxMinor: z.number().int(),
  /** 0 unless money has been, or is being, returned. */
  refundMinor: z.number().int(),
  refundStatus: z.enum(['pending', 'processed', 'failed']).nullable(),
  currency: currencySchema,
  paymentReference: z.string(),
});

export type Receipt = z.infer<typeof receiptSchema>;

/** `cursor` is the previous page's `nextCursor`. */
export const ledgerPageQuerySchema = z.strictObject({
  cursor: z
    .string()
    .regex(new RegExp(`^[1-9]\\d{0,${String(MAX_LEDGER_CURSOR_DIGITS - 1)}}$`))
    .optional(),
  limit: pageSizeSchema,
});

export type LedgerPageQuery = z.infer<typeof ledgerPageQuerySchema>;

/** A practitioner's balance and what made it up, latest first. */
export const earningsResponseSchema = z.strictObject({
  earnedMinor: z.number().int(),
  paidOutMinor: z.number().int(),
  dueMinor: z.number().int(),
  currency: currencySchema,
  items: z.array(
    z.strictObject({
      kind: z.enum(['earning', 'payout']),
      amountMinor: z.number().int(),
      occurredAt: z.iso.datetime(),
      /** The booking an earning is for; null for payouts. */
      bookingId: z.uuid().nullable(),
    }),
  ),
  nextCursor: z.string().nullable(),
});

export type EarningsResponse = z.infer<typeof earningsResponseSchema>;

export const payoutsDueQuerySchema = z.strictObject({
  cursor: z.uuid().optional(),
  limit: pageSizeSchema,
});

export type PayoutsDueQuery = z.infer<typeof payoutsDueQuerySchema>;

export const payoutsDueResponseSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      practitionerId: z.uuid(),
      displayName: z.string().nullable(),
      dueMinor: z.number().int(),
      currency: currencySchema,
    }),
  ),
  nextCursor: z.uuid().nullable(),
});

export type PayoutsDueResponse = z.infer<typeof payoutsDueResponseSchema>;

/** Body of `POST /api/v1/admin/payouts`: a transfer that has already been made. */
export const recordPayoutRequestSchema = z.strictObject({
  practitionerId: z.uuid(),
  amountMinor: z.number().int().positive(),
  /** Stored in capitals, so the same transfer is recognised however it is typed. */
  bankReference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,40}$/),
});

export type RecordPayoutRequest = z.infer<typeof recordPayoutRequestSchema>;

export const payoutSchema = z.strictObject({
  id: z.uuid(),
  practitionerId: z.uuid(),
  amountMinor: z.number().int(),
  currency: currencySchema,
  bankReference: z.string(),
  recordedAt: z.iso.datetime(),
});

export type PayoutResponse = z.infer<typeof payoutSchema>;
