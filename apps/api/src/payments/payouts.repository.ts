import { Inject, Injectable } from '@nestjs/common';
import {
  ledgerEntries,
  payouts,
  practitionerProfiles,
  type Database,
  type DatabaseTransaction,
} from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import type { RecordPayoutRequest } from '@spiritualhealing/shared';
import { and, asc, desc, eq, gt, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import { recordAuditEvent } from '../audit/audit-log.js';
import {
  IdempotencyKeyReusedError,
  NotFoundError,
  PayoutExceedsDueError,
} from '../common/errors/app-error.js';
import { DATABASE } from '../database/database.module.js';
import { PaymentStore } from './payment-store.js';

const CURRENCY = 'INR';

const PAYOUT_COLUMNS = {
  id: payouts.id,
  practitionerId: payouts.practitionerId,
  amountMinor: payouts.amountMinor,
  currency: payouts.currency,
  bankReference: payouts.bankReference,
  createdAt: payouts.createdAt,
} as const;

export interface PayoutRecord {
  readonly id: string;
  readonly practitionerId: string | null;
  readonly amountMinor: number;
  readonly currency: string;
  readonly bankReference: string;
  readonly createdAt: Date;
}

export interface Balance {
  readonly earnedMinor: number;
  readonly paidOutMinor: number;
}

export interface LedgerItem {
  readonly id: number;
  readonly kind: string;
  readonly amountMinor: number;
  readonly occurredAt: Date;
  readonly bookingId: string | null;
}

export interface BalanceDue {
  readonly practitionerId: string | null;
  readonly displayName: string | null;
  readonly dueMinor: number;
}

export interface NewPayout {
  readonly practitionerId: UserId;
  readonly details: RecordPayoutRequest;
  readonly recordedBy: UserId;
  readonly idempotencyKey: string;
  readonly correlationId: string;
}

const sumOf = (kind: 'earning' | 'payout') =>
  sql<number>`coalesce(sum(${ledgerEntries.amountMinor}) filter (where ${ledgerEntries.kind} = ${sql.raw(`'${kind}'`)}), 0)`.mapWith(
    Number,
  );

/** Balances are always summed from the ledger, never stored, so they cannot drift from it. */
@Injectable()
export class PayoutsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async findBalance(
    practitionerId: UserId,
    executor: Pick<Database, 'select'> = this.db,
  ): Promise<Balance> {
    const rows = await executor
      .select({ earnedMinor: sumOf('earning'), paidOutMinor: sumOf('payout') })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.practitionerId, practitionerId));
    return rows[0] ?? { earnedMinor: 0, paidOutMinor: 0 };
  }

  async listEntries(
    practitionerId: UserId,
    limit: number,
    beforeId: number | null,
  ): Promise<LedgerItem[]> {
    return this.db
      .select({
        id: ledgerEntries.id,
        kind: ledgerEntries.kind,
        amountMinor: ledgerEntries.amountMinor,
        occurredAt: ledgerEntries.occurredAt,
        bookingId: ledgerEntries.bookingId,
      })
      .from(ledgerEntries)
      .where(
        and(
          eq(ledgerEntries.practitionerId, practitionerId),
          inArray(ledgerEntries.kind, ['earning', 'payout']),
          beforeId === null ? undefined : lt(ledgerEntries.id, beforeId),
        ),
      )
      .orderBy(desc(ledgerEntries.id))
      .limit(limit);
  }

  async listDue(limit: number, afterPractitionerId: string | null): Promise<BalanceDue[]> {
    const dueMinor = sql<number>`${sumOf('earning')} - ${sumOf('payout')}`.mapWith(Number);
    return this.db
      .select({
        practitionerId: ledgerEntries.practitionerId,
        displayName: practitionerProfiles.displayName,
        dueMinor,
      })
      .from(ledgerEntries)
      .leftJoin(practitionerProfiles, eq(practitionerProfiles.userId, ledgerEntries.practitionerId))
      .where(
        and(
          isNotNull(ledgerEntries.practitionerId),
          afterPractitionerId === null
            ? undefined
            : gt(ledgerEntries.practitionerId, afterPractitionerId),
        ),
      )
      .groupBy(ledgerEntries.practitionerId, practitionerProfiles.displayName)
      .having(sql`${dueMinor} > 0`)
      .orderBy(asc(ledgerEntries.practitionerId))
      .limit(limit);
  }

  /** The profile is locked, so two admins recording at once can never pay out more than is due. */
  async record(payout: NewPayout): Promise<PayoutRecord> {
    const { practitionerId, details, recordedBy, idempotencyKey, correlationId } = payout;
    return this.db.transaction(async (tx) => {
      await lockPractitioner(tx, practitionerId);
      const previous = await tx
        .select(PAYOUT_COLUMNS)
        .from(payouts)
        .where(eq(payouts.idempotencyKey, idempotencyKey));
      if (previous[0] !== undefined) {
        if (!isSamePayout(previous[0], payout)) {
          throw new IdempotencyKeyReusedError();
        }
        return previous[0];
      }
      const { earnedMinor, paidOutMinor } = await this.findBalance(practitionerId, tx);
      if (details.amountMinor > earnedMinor - paidOutMinor) {
        throw new PayoutExceedsDueError();
      }
      const inserted = await tx
        .insert(payouts)
        .values({
          practitionerId,
          amountMinor: details.amountMinor,
          currency: CURRENCY,
          bankReference: details.bankReference,
          recordedBy,
          idempotencyKey,
        })
        .returning(PAYOUT_COLUMNS);
      const record = inserted[0];
      if (record === undefined) {
        throw new Error('Recording a payout returned no row');
      }
      await new PaymentStore(tx).addLedgerEntry({
        kind: 'payout',
        amountMinor: record.amountMinor,
        currency: record.currency,
        practitionerId,
        payoutId: record.id,
      });
      await recordAuditEvent(tx, {
        action: 'admin.payout_recorded',
        actorUserId: recordedBy,
        targetUserId: practitionerId,
        correlationId,
        details: { payoutId: record.id },
      });
      return record;
    });
  }

  async recordViewed(adminId: UserId, correlationId: string): Promise<void> {
    await recordAuditEvent(this.db, {
      action: 'admin.payouts_viewed',
      actorUserId: adminId,
      targetUserId: null,
      correlationId,
    });
  }
}

async function lockPractitioner(tx: DatabaseTransaction, practitionerId: UserId): Promise<void> {
  const rows = await tx
    .select({ userId: practitionerProfiles.userId })
    .from(practitionerProfiles)
    .where(eq(practitionerProfiles.userId, practitionerId))
    .for('update');
  if (rows.length === 0) {
    throw new NotFoundError('No such practitioner');
  }
}

function isSamePayout(record: PayoutRecord, { practitionerId, details }: NewPayout): boolean {
  return (
    record.practitionerId === practitionerId &&
    record.amountMinor === details.amountMinor &&
    record.bankReference === details.bankReference
  );
}
