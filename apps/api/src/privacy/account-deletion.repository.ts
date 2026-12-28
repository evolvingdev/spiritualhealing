import { Inject, Injectable } from '@nestjs/common';
import {
  bookings,
  ledgerEntries,
  payments,
  practitionerProfiles,
  userProfiles,
  type Database,
  type DatabaseTransaction,
} from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import { and, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import { recordAuditEvent, type AuditEvent } from '../audit/audit-log.js';
import { AccountDeletionBlockedError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { DATABASE } from '../database/database.module.js';

/** Why an account cannot be deleted yet. For the logs; the user is told about all of them at once. */
type Blocker = 'open_booking' | 'refund_owed' | 'earnings_due';

@Injectable()
export class AccountDeletionRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Deletes the identity, and through its cascades everything that belongs to the person. What
   * must be kept (bookings, payments, the ledger, the audit trail) loses its reference to them.
   */
  async delete(userId: UserId, audit: AuditEvent): Promise<void> {
    await this.db.transaction(async (tx) => {
      await lockForNewBookings(tx, userId);
      const blocker = await this.findBlocker(tx, userId);
      if (blocker !== null) {
        throw new AccountDeletionBlockedError(blocker);
      }
      await recordAuditEvent(tx, audit);
      await tx.execute(sql`select app.erase_user(${userId}::uuid)`);
    });
  }

  private async findBlocker(tx: DatabaseTransaction, userId: UserId): Promise<Blocker | null> {
    const openBookings = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          or(eq(bookings.clientId, userId), eq(bookings.practitionerId, userId)),
          or(
            eq(bookings.status, 'confirmed'),
            and(
              eq(bookings.status, 'pending_payment'),
              gt(bookings.holdExpiresAt, this.clock.now()),
            ),
          ),
        ),
      )
      .limit(1);
    if (openBookings.length > 0) {
      return 'open_booking';
    }
    const owedRefunds = await tx
      .select({ id: payments.id })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .where(
        and(
          eq(bookings.clientId, userId),
          or(
            eq(payments.status, 'refund_pending'),
            and(
              eq(payments.status, 'captured'),
              inArray(bookings.status, ['cancelled', 'expired']),
              or(isNull(bookings.confirmedAt), gt(bookings.refundMinor, 0)),
            ),
          ),
        ),
      )
      .limit(1);
    if (owedRefunds.length > 0) {
      return 'refund_owed';
    }
    const balances = await tx
      .select({
        dueMinor:
          sql<number>`coalesce(sum(case ${ledgerEntries.kind} when 'earning' then ${ledgerEntries.amountMinor} else -${ledgerEntries.amountMinor} end), 0)`.mapWith(
            Number,
          ),
      })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.practitionerId, userId));
    return (balances[0]?.dueMinor ?? 0) > 0 ? 'earnings_due' : null;
  }
}

/** Both are locked by every new booking, so none can appear between the check and the deletion. */
async function lockForNewBookings(tx: DatabaseTransaction, userId: UserId): Promise<void> {
  await tx
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .for('update');
  await tx
    .select({ userId: practitionerProfiles.userId })
    .from(practitionerProfiles)
    .where(eq(practitionerProfiles.userId, userId))
    .for('update');
}
