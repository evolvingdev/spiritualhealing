import { Inject, Injectable } from '@nestjs/common';
import type { Database, DatabaseTransaction } from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import {
  CONSENT_PURPOSES,
  consentListSchema,
  CURRENT_CONSENT_VERSIONS,
  type ConsentList,
  type ConsentPurposeDto,
  type ConsentResponse,
  type GrantConsentRequest,
} from '@spiritualhealing/shared';
import { recordAuditEvent } from '../audit/audit-log.js';
import type { AuthContext } from '../auth/auth-context.js';
import { PolicyVersionOutdatedError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { DATABASE } from '../database/database.module.js';
import { ConsentStore, isInForce } from './consent-store.js';

/** Deletes everything stored about one person for one purpose, in the given transaction. */
export type ConsentDataEraser = (tx: DatabaseTransaction, userId: UserId) => Promise<void>;

/** Separate, revocable consent for each use of sensitive data (ADR 0016, 0024). */
@Injectable()
export class ConsentsService {
  private readonly erasers = new Map<ConsentPurposeDto, ConsentDataEraser[]>();

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Each module that stores data for a purpose registers how to delete it, in `onModuleInit`. */
  registerEraser(purpose: ConsentPurposeDto, eraser: ConsentDataEraser): void {
    this.erasers.set(purpose, [...(this.erasers.get(purpose) ?? []), eraser]);
  }

  async list(auth: AuthContext): Promise<ConsentList> {
    const store = new ConsentStore(this.db);
    const items = await Promise.all(
      CONSENT_PURPOSES.map(async (purpose): Promise<ConsentResponse> => {
        const latest = await store.findLatest(auth.userId, purpose);
        return {
          purpose,
          isGranted: latest !== null && isInForce(latest, purpose),
          currentVersion: CURRENT_CONSENT_VERSIONS[purpose],
          decidedAt: latest?.occurredAt.toISOString() ?? null,
        };
      }),
    );
    return consentListSchema.parse({ items });
  }

  /** Agreeing to wording the user was not shown proves nothing, so the version must be current. */
  async grant(
    auth: AuthContext,
    purpose: ConsentPurposeDto,
    { version }: GrantConsentRequest,
    correlationId: string,
  ): Promise<void> {
    if (version !== CURRENT_CONSENT_VERSIONS[purpose]) {
      throw new PolicyVersionOutdatedError();
    }
    await this.db.transaction(async (tx) => {
      const store = new ConsentStore(tx);
      await store.lockForDecision(auth.userId, purpose);
      const latest = await store.findLatest(auth.userId, purpose);
      if (latest !== null && isInForce(latest, purpose)) {
        return;
      }
      await store.record(auth.userId, purpose, 'granted', this.clock.now());
      await recordAuditEvent(tx, {
        action: 'account.consent_granted',
        actorUserId: auth.userId,
        targetUserId: auth.userId,
        correlationId,
        details: { purpose, version },
      });
    });
  }

  /** Withdraws the consent and deletes what was stored under it, together or not at all. */
  async withdraw(
    auth: AuthContext,
    purpose: ConsentPurposeDto,
    correlationId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const store = new ConsentStore(tx);
      await store.lockForDecision(auth.userId, purpose);
      const latest = await store.findLatest(auth.userId, purpose);
      if (latest?.action !== 'granted') {
        return;
      }
      for (const erase of this.erasers.get(purpose) ?? []) {
        await erase(tx, auth.userId);
      }
      await store.record(auth.userId, purpose, 'withdrawn', this.clock.now());
      await recordAuditEvent(tx, {
        action: 'account.consent_withdrawn',
        actorUserId: auth.userId,
        targetUserId: auth.userId,
        correlationId,
        details: { purpose },
      });
    });
  }
}
