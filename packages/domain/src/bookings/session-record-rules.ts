import type { BookingStatus } from './booking-rules.js';

export interface RecordedSession {
  /** As it applies now: an unpaid hold that ran out is `expired`. */
  readonly status: BookingStatus;
  readonly endsAt: Date;
}

/** Clients can prepare from the moment they hold a slot until the session is over. */
export function canWriteIntake({ status, endsAt }: RecordedSession, now: Date): boolean {
  return (status === 'pending_payment' || status === 'confirmed') && now < endsAt;
}

/** A practitioner sees and keeps records only for sessions that are going ahead or were held. */
export function canPractitionerUseRecords(status: BookingStatus): boolean {
  return status === 'confirmed' || status === 'completed';
}
