import type { ClientBooking } from '@spiritualhealing/shared';

/**
 * Whether cancelling at this moment gives the money back, judged by the deadline the API states.
 * Only for telling people what to expect: the API decides when the booking is cancelled.
 */
export function isRefundable(
  { status, freeCancellationUntil }: Pick<ClientBooking, 'status' | 'freeCancellationUntil'>,
  now: Date = new Date(),
): boolean {
  return status === 'confirmed' && now.getTime() <= Date.parse(freeCancellationUntil);
}
