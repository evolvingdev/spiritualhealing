import { Inject, Injectable } from '@nestjs/common';
import { practitionerProfiles, type Database } from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { recordAuditEvent, type AuditEvent } from '../audit/audit-log.js';
import { NotFoundError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { DATABASE } from '../database/database.module.js';

export type SuspensionChange = Pick<AuditEvent, 'actorUserId' | 'correlationId'> & {
  readonly targetUserId: UserId;
  readonly isSuspended: boolean;
};

@Injectable()
export class ModerationRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Idempotent, and audited only when something changed. */
  async setSuspended({ isSuspended, ...audit }: SuspensionChange): Promise<void> {
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const changed = await tx
        .update(practitionerProfiles)
        .set({ suspendedAt: isSuspended ? now : null, updatedAt: now })
        .where(
          and(
            eq(practitionerProfiles.userId, audit.targetUserId),
            isSuspended
              ? isNull(practitionerProfiles.suspendedAt)
              : isNotNull(practitionerProfiles.suspendedAt),
          ),
        )
        .returning({ userId: practitionerProfiles.userId });
      if (changed.length > 0) {
        await recordAuditEvent(tx, {
          action: isSuspended ? 'admin.practitioner_suspended' : 'admin.practitioner_reinstated',
          ...audit,
        });
        return;
      }
      const existing = await tx
        .select({ userId: practitionerProfiles.userId })
        .from(practitionerProfiles)
        .where(eq(practitionerProfiles.userId, audit.targetUserId));
      if (existing.length === 0) {
        throw new NotFoundError('No practitioner profile for that user');
      }
    });
  }
}
