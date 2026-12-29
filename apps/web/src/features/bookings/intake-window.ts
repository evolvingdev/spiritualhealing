import type { ClientBooking } from '@spiritualhealing/shared';

/** Whether to offer the form, or only show what was written. The API has the last word. */
export function isIntakeOpen(
  { status, endsAt }: Pick<ClientBooking, 'status' | 'endsAt'>,
  now: Date = new Date(),
): boolean {
  return (status === 'pending_payment' || status === 'confirmed') && now < new Date(endsAt);
}
