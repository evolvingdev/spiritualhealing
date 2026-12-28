import { practitionerProfiles, type Database } from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import { eq } from 'drizzle-orm';
import { PractitionerProfileIncompleteError } from '../common/errors/app-error.js';

/**
 * Serialises changes to one practitioner's services and hours, so that "count, then insert" and
 * "delete all, then insert" are safe against a concurrent request. Released with the transaction.
 */
export async function lockPractitionerProfile(
  tx: Pick<Database, 'select'>,
  practitionerId: UserId,
): Promise<void> {
  const rows = await tx
    .select({ userId: practitionerProfiles.userId })
    .from(practitionerProfiles)
    .where(eq(practitionerProfiles.userId, practitionerId))
    .for('update');
  if (rows.length === 0) {
    throw new PractitionerProfileIncompleteError('The practitioner has no profile yet');
  }
}
