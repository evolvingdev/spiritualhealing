import { z } from 'zod';
import { pageSizeSchema } from '../pagination/cursor-page.schema.js';

const CURSOR_MAX_LENGTH = 200;

/** Sent with every request that creates something, so that a retry never creates it twice. */
export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const idempotencyKeySchema = z.uuid();

export const bookingStatusSchema = z.enum([
  'pending_payment',
  'confirmed',
  'completed',
  'cancelled',
  'expired',
]);

const bookingPartySchema = z.enum(['client', 'practitioner', 'admin']);
const instantSchema = z.iso.datetime();

/** Body of `POST /api/v1/bookings`. Price, duration and practitioner all come from the service. */
export const createBookingRequestSchema = z.strictObject({
  serviceId: z.uuid(),
  /** One of the start times offered by the slots endpoint. */
  startsAt: z.iso.datetime({ offset: true }),
});

export type CreateBookingRequest = z.infer<typeof createBookingRequestSchema>;

export const rescheduleBookingRequestSchema = z.strictObject({
  startsAt: z.iso.datetime({ offset: true }),
});

export type RescheduleBookingRequest = z.infer<typeof rescheduleBookingRequestSchema>;

/**
 * Body of `POST /api/v1/bookings/:id/cancel`: what the client was told before deciding. If a
 * payment has arrived or the refund deadline has passed since, nothing is cancelled.
 */
export const cancelBookingRequestSchema = z.strictObject({
  expectedStatus: z.enum(['pending_payment', 'confirmed']),
  expectedRefundMinor: z.number().int().min(0),
});

export type CancelBookingRequest = z.infer<typeof cancelBookingRequestSchema>;

/** `upcoming` is soonest first and includes a session in progress; `past` is latest first. */
export const bookingListQuerySchema = z.strictObject({
  period: z.enum(['upcoming', 'past']).default('upcoming'),
  cursor: z.string().max(CURSOR_MAX_LENGTH).optional(),
  limit: pageSizeSchema,
});

export type BookingListQuery = z.infer<typeof bookingListQuerySchema>;

export const adminBookingListQuerySchema = bookingListQuerySchema.extend({
  clientId: z.uuid().optional(),
  practitionerId: z.uuid().optional(),
});

export type AdminBookingListQuery = z.infer<typeof adminBookingListQuerySchema>;

const bookingShape = {
  id: z.uuid(),
  status: bookingStatusSchema,
  serviceTitle: z.string(),
  startsAt: instantSchema,
  endsAt: instantSchema,
  priceMinor: z.number().int(),
  currency: z.literal('INR'),
  /** Null unless cancelled. */
  cancelledBy: bookingPartySchema.nullable(),
  /** What the cancellation gives back, in paise. Null unless cancelled. */
  refundMinor: z.number().int().nullable(),
};

/** A booking as the client who made it sees it. */
export const clientBookingSchema = z.strictObject({
  ...bookingShape,
  /** Where to look for free times when moving the session. Null once the service no longer exists. */
  serviceId: z.uuid().nullable(),
  /** Null once the practitioner's account no longer exists. */
  practitioner: z.strictObject({ slug: z.string(), displayName: z.string() }).nullable(),
  /** Pay before this, or the slot is released. Null unless payment is pending. */
  holdExpiresAt: instantSchema.nullable(),
  /** Cancelling up to this instant refunds everything; after it, nothing. */
  freeCancellationUntil: instantSchema,
  canCancel: z.boolean(),
  canReschedule: z.boolean(),
  /** Only while the booking is confirmed. */
  meetingUrl: z.string().nullable(),
});

export type ClientBooking = z.infer<typeof clientBookingSchema>;

/** A booking as its practitioner sees it. Unpaid bookings are not shown to them. */
export const practitionerBookingSchema = z.strictObject({
  ...bookingShape,
  /** Null once the client's account no longer exists. */
  client: z.strictObject({ displayName: z.string() }).nullable(),
  canCancel: z.boolean(),
});

export type PractitionerBooking = z.infer<typeof practitionerBookingSchema>;

/** A booking as an admin sees it: IDs, not names. */
export const adminBookingSchema = z.strictObject({
  ...bookingShape,
  clientId: z.uuid().nullable(),
  practitionerId: z.uuid().nullable(),
  canCancel: z.boolean(),
});

export type AdminBooking = z.infer<typeof adminBookingSchema>;

const pageOf = <Item extends z.ZodType>(item: Item) =>
  z.strictObject({ items: z.array(item), nextCursor: z.string().nullable() });

export const clientBookingListSchema = pageOf(clientBookingSchema);
export const practitionerBookingListSchema = pageOf(practitionerBookingSchema);
export const adminBookingListSchema = pageOf(adminBookingSchema);

export type ClientBookingList = z.infer<typeof clientBookingListSchema>;
export type PractitionerBookingList = z.infer<typeof practitionerBookingListSchema>;
export type AdminBookingList = z.infer<typeof adminBookingListSchema>;
