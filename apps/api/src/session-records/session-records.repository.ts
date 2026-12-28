import { Inject, Injectable } from '@nestjs/common';
import {
  sessionIntakes,
  sessionNotes,
  type Database,
  type DatabaseTransaction,
} from '@spiritualhealing/db';
import type { BookingId, UserId } from '@spiritualhealing/domain';
import { eq } from 'drizzle-orm';
import { recordAuditEvent, type AuditEvent } from '../audit/audit-log.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { ConsentStore } from '../consents/consent-store.js';
import { DATABASE } from '../database/database.module.js';

const CONSENT_PURPOSE = 'session_records';

export interface EncryptedRecord {
  readonly content: Buffer;
  readonly updatedAt: Date;
}

/** Ciphertext only: this layer never sees what people wrote. */
@Injectable()
export class SessionRecordsRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async findIntake(bookingId: BookingId): Promise<EncryptedRecord | null> {
    const rows = await this.db
      .select({ content: sessionIntakes.content, updatedAt: sessionIntakes.updatedAt })
      .from(sessionIntakes)
      .where(eq(sessionIntakes.bookingId, bookingId));
    return rows[0] ?? null;
  }

  async findNotes(bookingId: BookingId): Promise<EncryptedRecord | null> {
    const rows = await this.db
      .select({ content: sessionNotes.content, updatedAt: sessionNotes.updatedAt })
      .from(sessionNotes)
      .where(eq(sessionNotes.bookingId, bookingId));
    return rows[0] ?? null;
  }

  async saveIntake(bookingId: BookingId, clientId: UserId, content: Buffer): Promise<void> {
    await this.db.transaction(async (tx) => {
      await new ConsentStore(tx).requireGranted(clientId, CONSENT_PURPOSE);
      await tx
        .insert(sessionIntakes)
        .values({ bookingId, clientId, content })
        .onConflictDoUpdate({
          target: sessionIntakes.bookingId,
          set: { content, updatedAt: this.clock.now() },
        });
    });
  }

  /** The notes are about the client, so it is the client's consent that counts. */
  async saveNotes(
    bookingId: BookingId,
    clientId: UserId,
    practitionerId: UserId,
    content: Buffer,
    audit: AuditEvent,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await new ConsentStore(tx).requireGranted(clientId, CONSENT_PURPOSE);
      await tx
        .insert(sessionNotes)
        .values({ bookingId, clientId, practitionerId, content })
        .onConflictDoUpdate({
          target: sessionNotes.bookingId,
          set: { content, updatedAt: this.clock.now() },
        });
      await recordAuditEvent(tx, audit);
    });
  }

  async recordAccess(audit: AuditEvent): Promise<void> {
    await recordAuditEvent(this.db, audit);
  }

  async eraseClient(tx: DatabaseTransaction, clientId: UserId): Promise<void> {
    await tx.delete(sessionIntakes).where(eq(sessionIntakes.clientId, clientId));
    await tx.delete(sessionNotes).where(eq(sessionNotes.clientId, clientId));
  }
}
