import { Inject, Injectable } from '@nestjs/common';
import { PAYOUT_BANK_REFERENCE_CONSTRAINT } from '@spiritualhealing/db';
import { parseUserId } from '@spiritualhealing/domain';
import {
  earningsResponseSchema,
  payoutsDueResponseSchema,
  payoutSchema,
  type EarningsResponse,
  type LedgerPageQuery,
  type PayoutResponse,
  type PayoutsDueQuery,
  type PayoutsDueResponse,
  type RecordPayoutRequest,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { PayoutAlreadyRecordedError, ValidationError } from '../common/errors/app-error.js';
import { violatesConstraint } from '../database/postgres-error.js';
import { PayoutsRepository } from './payouts.repository.js';

const CURRENCY = 'INR';

/** What practitioners are owed, and the bank transfers that settle it (ADR 0024: made by hand). */
@Injectable()
export class PayoutsService {
  constructor(@Inject(PayoutsRepository) private readonly payouts: PayoutsRepository) {}

  async getEarnings(auth: AuthContext, query: LedgerPageQuery): Promise<EarningsResponse> {
    const beforeId = query.cursor === undefined ? null : Number(query.cursor);
    const [balance, found] = await Promise.all([
      this.payouts.findBalance(auth.userId),
      this.payouts.listEntries(auth.userId, query.limit + 1, beforeId),
    ]);
    const items = found.slice(0, query.limit);
    const last = items.at(-1);
    return earningsResponseSchema.parse({
      ...balance,
      dueMinor: balance.earnedMinor - balance.paidOutMinor,
      currency: CURRENCY,
      items: items.map(({ kind, amountMinor, occurredAt, bookingId }) => ({
        kind,
        amountMinor,
        occurredAt: occurredAt.toISOString(),
        bookingId,
      })),
      nextCursor: found.length > query.limit && last !== undefined ? String(last.id) : null,
    });
  }

  async listDue(
    admin: AuthContext,
    { cursor, limit }: PayoutsDueQuery,
    correlationId: string,
  ): Promise<PayoutsDueResponse> {
    await this.payouts.recordViewed(admin.userId, correlationId);
    const found = await this.payouts.listDue(limit + 1, cursor ?? null);
    const items = found.slice(0, limit);
    return payoutsDueResponseSchema.parse({
      items: items.map((due) => ({ ...due, currency: CURRENCY })),
      nextCursor: found.length > limit ? items.at(-1)?.practitionerId : null,
    });
  }

  async record(
    admin: AuthContext,
    details: RecordPayoutRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<PayoutResponse> {
    const practitionerId = parseUserId(details.practitionerId);
    if (practitionerId === null) {
      throw new ValidationError('practitionerId is not a UUID');
    }
    const { createdAt, ...payout } = await this.payouts
      .record({
        practitionerId,
        details,
        recordedBy: admin.userId,
        idempotencyKey,
        correlationId,
      })
      .catch((error: unknown) => {
        throw violatesConstraint(error, PAYOUT_BANK_REFERENCE_CONSTRAINT)
          ? new PayoutAlreadyRecordedError()
          : error;
      });
    return payoutSchema.parse({ ...payout, recordedAt: createdAt.toISOString() });
  }
}
