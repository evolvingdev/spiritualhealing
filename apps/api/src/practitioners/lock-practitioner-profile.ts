import { practitionerProfiles, type Database } from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import { eq } from 'drizzle-orm';
import { PractitionerProfileIncompleteError } from '../common/errors/app-error.js';

/**
 * Serialises changes to one practitioner's services, hours and bookings, so that "check, then
 * insert" is safe against a concurrent request. Released with the transaction. Take this lock
 * before locking any booking, always in that order, so that transactions cannot deadlock.
 */
export async function lockPractitionerProfile(
  tx: Pick<Database, 'select'>,
  practitionerId: UserId,
): Promise<{ readonly timeZone: string }> {
  const rows = await tx
    .select({ timeZone: practitionerProfiles.timeZone })
    .from(practitionerProfiles)
    .where(eq(practitionerProfiles.userId, practitionerId))
    .for('update');
  const profile = rows[0];
  if (profile === undefined) {
    throw new PractitionerProfileIncompleteError('The practitioner has no profile yet');
  }
  return profile;
}
