import { Inject, Injectable } from '@nestjs/common';
import {
  journalEntries,
  moodCheckins,
  practiceLogs,
  practices,
  type Database,
  type DatabaseTransaction,
} from '@spiritualhealing/db';
import type { CalendarDate, UserId } from '@spiritualhealing/domain';
import { and, asc, count, desc, eq, gte, lte, max, sql, sum } from 'drizzle-orm';
import { LimitReachedError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { ConsentStore } from '../consents/consent-store.js';
import { DATABASE } from '../database/database.module.js';
import type { DateCursor } from './date-cursor.js';

const CONSENT_PURPOSE = 'self_tracking';
/** Also what keeps the unpaginated list, which decrypts each one, short. */
const MAX_PRACTICES = 20;

export interface MoodRecord {
  readonly entryDate: CalendarDate;
  readonly content: Buffer;
}

export interface PracticeRecord {
  readonly id: string;
  readonly content: Buffer;
  readonly isActive: boolean;
}

export interface PracticeLogRecord {
  readonly id: string;
  readonly entryDate: CalendarDate;
  readonly durationMinutes: number;
  readonly content: Buffer;
}

export interface PracticeTotals {
  readonly practiceId: string;
  readonly totalSessions: number;
  readonly totalMinutes: number;
  readonly lastPracticedOn: CalendarDate | null;
}

export interface JournalRecord {
  readonly id: string;
  readonly entryDate: CalendarDate;
  readonly content: Buffer;
  readonly updatedAt: Date;
}

/**
 * Ciphertext and dates only. Every query names the owner, and every write checks the owner's
 * consent in the same transaction. There is deliberately no way to query across users.
 */
@Injectable()
export class TrackingRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /* Mood */

  async listMood(userId: UserId, from: CalendarDate, to: CalendarDate): Promise<MoodRecord[]> {
    return this.db
      .select({ entryDate: moodCheckins.entryDate, content: moodCheckins.content })
      .from(moodCheckins)
      .where(
        and(
          eq(moodCheckins.userId, userId),
          gte(moodCheckins.entryDate, from),
          lte(moodCheckins.entryDate, to),
        ),
      )
      .orderBy(asc(moodCheckins.entryDate));
  }

  async saveMood(userId: UserId, entryDate: CalendarDate, content: Buffer): Promise<void> {
    await this.writing(userId, async (tx) => {
      await tx
        .insert(moodCheckins)
        .values({ userId, entryDate, content })
        .onConflictDoUpdate({
          target: [moodCheckins.userId, moodCheckins.entryDate],
          set: { content, updatedAt: this.clock.now() },
        });
    });
  }

  async deleteMood(userId: UserId, entryDate: CalendarDate): Promise<boolean> {
    const deleted = await this.db
      .delete(moodCheckins)
      .where(and(eq(moodCheckins.userId, userId), eq(moodCheckins.entryDate, entryDate)))
      .returning({ entryDate: moodCheckins.entryDate });
    return deleted.length > 0;
  }

  /* Practices */

  async listPractices(userId: UserId): Promise<PracticeRecord[]> {
    return this.db
      .select({ id: practices.id, content: practices.content, isActive: practices.isActive })
      .from(practices)
      .where(eq(practices.userId, userId))
      .orderBy(asc(practices.createdAt), asc(practices.id));
  }

  async findPractice(userId: UserId, id: string): Promise<PracticeRecord | null> {
    const rows = await this.db
      .select({ id: practices.id, content: practices.content, isActive: practices.isActive })
      .from(practices)
      .where(and(eq(practices.id, id), eq(practices.userId, userId)));
    return rows[0] ?? null;
  }

  async createPractice(userId: UserId, practice: PracticeRecord): Promise<void> {
    await this.writing(userId, async (tx) => {
      // Consent takes a shared lock; counting before inserting needs one of its own.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`practices:${userId}`}, 0))`,
      );
      const existing = await tx
        .select({ total: count() })
        .from(practices)
        .where(eq(practices.userId, userId));
      if ((existing[0]?.total ?? 0) >= MAX_PRACTICES) {
        throw new LimitReachedError('The user has the maximum number of practices');
      }
      await tx.insert(practices).values({ userId, ...practice });
    });
  }

  /** False when the practice does not exist or is someone else's. */
  async updatePractice(userId: UserId, practice: PracticeRecord): Promise<boolean> {
    return this.writing(userId, async (tx) => {
      const updated = await tx
        .update(practices)
        .set({
          content: practice.content,
          isActive: practice.isActive,
          updatedAt: this.clock.now(),
        })
        .where(and(eq(practices.id, practice.id), eq(practices.userId, userId)))
        .returning({ id: practices.id });
      return updated.length > 0;
    });
  }

  /** Its logs go with it, through the cascade. */
  async deletePractice(userId: UserId, id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(practices)
      .where(and(eq(practices.id, id), eq(practices.userId, userId)))
      .returning({ id: practices.id });
    return deleted.length > 0;
  }

  async listLogs(
    userId: UserId,
    practiceId: string,
    limit: number,
    after: DateCursor | null,
  ): Promise<PracticeLogRecord[]> {
    return this.db
      .select({
        id: practiceLogs.id,
        entryDate: practiceLogs.entryDate,
        durationMinutes: practiceLogs.durationMinutes,
        content: practiceLogs.content,
      })
      .from(practiceLogs)
      .where(
        and(
          eq(practiceLogs.userId, userId),
          eq(practiceLogs.practiceId, practiceId),
          after === null
            ? undefined
            : sql`(${practiceLogs.entryDate}, ${practiceLogs.id}) < (${after.date}::date, ${after.id}::uuid)`,
        ),
      )
      .orderBy(desc(practiceLogs.entryDate), desc(practiceLogs.id))
      .limit(limit);
  }

  async addLog(userId: UserId, practiceId: string, log: PracticeLogRecord): Promise<void> {
    await this.writing(userId, async (tx) => {
      await tx.insert(practiceLogs).values({ userId, practiceId, ...log });
    });
  }

  async deleteLog(userId: UserId, practiceId: string, logId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(practiceLogs)
      .where(
        and(
          eq(practiceLogs.id, logId),
          eq(practiceLogs.practiceId, practiceId),
          eq(practiceLogs.userId, userId),
        ),
      )
      .returning({ id: practiceLogs.id });
    return deleted.length > 0;
  }

  async sumPractices(userId: UserId): Promise<PracticeTotals[]> {
    return this.db
      .select({
        practiceId: practiceLogs.practiceId,
        totalSessions: count(),
        totalMinutes: sum(practiceLogs.durationMinutes).mapWith(Number),
        lastPracticedOn: max(practiceLogs.entryDate),
      })
      .from(practiceLogs)
      .where(eq(practiceLogs.userId, userId))
      .groupBy(practiceLogs.practiceId);
  }

  /** The distinct days each practice was done on, since `from`. */
  async listPracticeDates(
    userId: UserId,
    from: CalendarDate,
  ): Promise<{ practiceId: string; entryDate: CalendarDate }[]> {
    return this.db
      .selectDistinct({ practiceId: practiceLogs.practiceId, entryDate: practiceLogs.entryDate })
      .from(practiceLogs)
      .where(and(eq(practiceLogs.userId, userId), gte(practiceLogs.entryDate, from)));
  }

  /* Journal */

  async listJournal(
    userId: UserId,
    limit: number,
    after: DateCursor | null,
  ): Promise<JournalRecord[]> {
    return this.selectJournal()
      .where(
        and(
          eq(journalEntries.userId, userId),
          after === null
            ? undefined
            : sql`(${journalEntries.entryDate}, ${journalEntries.id}) < (${after.date}::date, ${after.id}::uuid)`,
        ),
      )
      .orderBy(desc(journalEntries.entryDate), desc(journalEntries.id))
      .limit(limit);
  }

  async findJournalEntry(userId: UserId, id: string): Promise<JournalRecord | null> {
    const rows = await this.selectJournal().where(
      and(eq(journalEntries.id, id), eq(journalEntries.userId, userId)),
    );
    return rows[0] ?? null;
  }

  async createJournalEntry(
    userId: UserId,
    entry: Pick<JournalRecord, 'id' | 'entryDate' | 'content'>,
  ): Promise<void> {
    await this.writing(userId, async (tx) => {
      await tx.insert(journalEntries).values({ userId, ...entry });
    });
  }

  async updateJournalEntry(
    userId: UserId,
    { id, entryDate, content }: Pick<JournalRecord, 'id' | 'entryDate' | 'content'>,
  ): Promise<boolean> {
    return this.writing(userId, async (tx) => {
      const updated = await tx
        .update(journalEntries)
        .set({ entryDate, content, updatedAt: this.clock.now() })
        .where(and(eq(journalEntries.id, id), eq(journalEntries.userId, userId)))
        .returning({ id: journalEntries.id });
      return updated.length > 0;
    });
  }

  async deleteJournalEntry(userId: UserId, id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(journalEntries)
      .where(and(eq(journalEntries.id, id), eq(journalEntries.userId, userId)))
      .returning({ id: journalEntries.id });
    return deleted.length > 0;
  }

  /* Consent */

  async eraseAll(tx: DatabaseTransaction, userId: UserId): Promise<void> {
    await tx.delete(moodCheckins).where(eq(moodCheckins.userId, userId));
    await tx.delete(practices).where(eq(practices.userId, userId));
    await tx.delete(journalEntries).where(eq(journalEntries.userId, userId));
  }

  private selectJournal() {
    return this.db
      .select({
        id: journalEntries.id,
        entryDate: journalEntries.entryDate,
        content: journalEntries.content,
        updatedAt: journalEntries.updatedAt,
      })
      .from(journalEntries);
  }

  private writing<Result>(
    userId: UserId,
    work: (tx: DatabaseTransaction) => Promise<Result>,
  ): Promise<Result> {
    return this.db.transaction(async (tx) => {
      await new ConsentStore(tx).requireGranted(userId, CONSENT_PURPOSE);
      return work(tx);
    });
  }
}
