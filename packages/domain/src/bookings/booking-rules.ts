import { DAY_MS, MINUTE_MS } from '../time.js';

/** The rules decided in ADR 0024. */
export const PAYMENT_HOLD_MS = 15 * MINUTE_MS;
export const MAX_UNPAID_HOLDS_PER_CLIENT = 3;
export const MAX_RESCHEDULES = 1;
/** Copied onto each booking, so changing it never alters a booking already made. */
export const REFUND_CUTOFF_MINUTES = DAY_MS / MINUTE_MS;

export type BookingStatus = 'pending_payment' | 'confirmed' | 'completed' | 'cancelled' | 'expired';

export type BookingParty = 'client' | 'practitioner' | 'admin';

const ALLOWED_TRANSITIONS: Readonly<Record<BookingStatus, ReadonlySet<BookingStatus>>> = {
  pending_payment: new Set<BookingStatus>(['confirmed', 'cancelled', 'expired']),
  confirmed: new Set<BookingStatus>(['completed', 'cancelled']),
  completed: new Set<BookingStatus>(),
  cancelled: new Set<BookingStatus>(),
  expired: new Set<BookingStatus>(),
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return ALLOWED_TRANSITIONS[from].has(to);
}

export interface BookingState {
  readonly status: BookingStatus;
  readonly startsAt: Date;
  readonly holdExpiresAt: Date;
  readonly priceMinor: number;
  readonly refundCutoffMinutes: number;
  readonly rescheduleCount: number;
}

/** The status that applies now: an unpaid hold is over the moment it expires, not when a job says so. */
export function currentStatus(
  { status, holdExpiresAt }: Pick<BookingState, 'status' | 'holdExpiresAt'>,
  now: Date,
): BookingStatus {
  return status === 'pending_payment' && holdExpiresAt <= now ? 'expired' : status;
}

/** The last instant at which the client may still cancel for a full refund, or reschedule. */
export function freeCancellationUntil({
  startsAt,
  refundCutoffMinutes,
}: Pick<BookingState, 'startsAt' | 'refundCutoffMinutes'>): Date {
  return new Date(startsAt.getTime() - refundCutoffMinutes * MINUTE_MS);
}

/**
 * Clients cannot cancel a session that has started. The practitioner and admins can until it is
 * completed, which is how a no-show is refunded.
 */
export function canCancel(booking: BookingState, by: BookingParty, now: Date): boolean {
  return (
    canTransition(currentStatus(booking, now), 'cancelled') &&
    (by !== 'client' || now < booking.startsAt)
  );
}

/** What cancelling now gives back. Nothing was paid for a booking that was never confirmed. */
export function refundOnCancellation(booking: BookingState, by: BookingParty, now: Date): number {
  if (booking.status !== 'confirmed') {
    return 0;
  }
  return by !== 'client' || now <= freeCancellationUntil(booking) ? booking.priceMinor : 0;
}

export function canReschedule(booking: BookingState, now: Date): boolean {
  return (
    booking.status === 'confirmed' &&
    booking.rescheduleCount < MAX_RESCHEDULES &&
    now <= freeCancellationUntil(booking)
  );
}
