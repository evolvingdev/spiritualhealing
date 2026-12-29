import { sessionRecordSchema, type SessionRecord } from '@spiritualhealing/shared';
import { requireId } from '@/features/bookings/booking-queries';
import { queryApi } from '@/lib/api/api-client';
import { unwrap } from '@/lib/api/unwrap';

async function readRecord(path: string): Promise<SessionRecord> {
  return unwrap(await queryApi({ method: 'GET', path, responseSchema: sessionRecordSchema }));
}

export async function getOwnIntake(bookingId: string): Promise<SessionRecord> {
  return readRecord(`/bookings/${requireId(bookingId)}/intake`);
}

/** Audited by the API every time: read it only when the practitioner asked to see it. */
export async function getClientIntake(bookingId: string): Promise<SessionRecord> {
  return readRecord(`/practitioner/bookings/${requireId(bookingId)}/intake`);
}

/** Audited, like the intake. */
export async function getSessionNotes(bookingId: string): Promise<SessionRecord> {
  return readRecord(`/practitioner/bookings/${requireId(bookingId)}/notes`);
}
