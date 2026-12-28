import {
  consentEvents,
  type ConsentActionValue,
  type ConsentPurposeValue,
  type Database,
  type DatabaseTransaction,
} from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import { CURRENT_CONSENT_VERSIONS } from '@spiritualhealing/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import { ConsentRequiredError } from '../common/errors/app-error.js';

export interface ConsentDecision {
  readonly action: ConsentActionValue;
  readonly version: string;
  readonly occurredAt: Date;
}

/** Consent queries on the database or an open transaction. */
export class ConsentStore {
  constructor(private readonly executor: Database | DatabaseTransaction) {}

  /** What applies now is simply the latest decision. */
  async findLatest(userId: UserId, purpose: ConsentPurposeValue): Promise<ConsentDecision | null> {
    const rows = await this.executor
      .select({
        action: consentEvents.action,
        version: consentEvents.version,
        occurredAt: consentEvents.occurredAt,
      })
      .from(consentEvents)
      .where(and(eq(consentEvents.userId, userId), eq(consentEvents.purpose, purpose)))
      .orderBy(desc(consentEvents.id))
      .limit(1);
    return rows[0] ?? null;
  }

  async record(
    userId: UserId,
    purpose: ConsentPurposeValue,
    action: ConsentActionValue,
    occurredAt: Date,
  ): Promise<void> {
    await this.executor.insert(consentEvents).values({
      userId,
      purpose,
      action,
      version: CURRENT_CONSENT_VERSIONS[purpose],
      occurredAt,
    });
  }

  /**
   * Call first in every transaction that stores data for this purpose. Throws unless the current
   * wording was agreed to, and holds off a withdrawal until the transaction ends, so that nothing
   * can be written just after a withdrawal deleted everything.
   */
  async requireGranted(userId: UserId, purpose: ConsentPurposeValue): Promise<void> {
    await this.executor.execute(
      sql`select pg_advisory_xact_lock_shared(${lockKey(userId, purpose)})`,
    );
    const latest = await this.findLatest(userId, purpose);
    if (latest === null || !isInForce(latest, purpose)) {
      throw new ConsentRequiredError(purpose);
    }
  }

  /** Waits for writes in progress, and keeps new ones out until the transaction ends. */
  async lockForDecision(userId: UserId, purpose: ConsentPurposeValue): Promise<void> {
    await this.executor.execute(sql`select pg_advisory_xact_lock(${lockKey(userId, purpose)})`);
  }
}

export function isInForce(
  { action, version }: ConsentDecision,
  purpose: ConsentPurposeValue,
): boolean {
  return action === 'granted' && version === CURRENT_CONSENT_VERSIONS[purpose];
}

function lockKey(userId: UserId, purpose: ConsentPurposeValue) {
  return sql`hashtextextended(${`consent:${purpose}:${userId}`}, 0)`;
}
