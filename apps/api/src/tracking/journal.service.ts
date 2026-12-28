import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  journalContentSchema,
  journalEntryListSchema,
  journalEntrySchema,
  type JournalEntry,
  type JournalEntryList,
  type SaveJournalEntryRequest,
  type TrackingPageQuery,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { NotFoundError } from '../common/errors/app-error.js';
import { decodeDateCursor, encodeDateCursor } from './date-cursor.js';
import { TrackingContentService } from './tracking-content.service.js';
import { TrackingRepository, type JournalRecord } from './tracking.repository.js';

@Injectable()
export class JournalService {
  constructor(
    @Inject(TrackingRepository) private readonly tracking: TrackingRepository,
    @Inject(TrackingContentService) private readonly content: TrackingContentService,
  ) {}

  async list(auth: AuthContext, { cursor, limit }: TrackingPageQuery): Promise<JournalEntryList> {
    const found = await this.tracking.listJournal(auth.userId, limit + 1, decodeDateCursor(cursor));
    const page = found.slice(0, limit);
    const last = page.at(-1);
    return journalEntryListSchema.parse({
      items: await Promise.all(page.map((record) => this.open(auth, record))),
      nextCursor:
        found.length > limit && last !== undefined
          ? encodeDateCursor({ date: last.entryDate, id: last.id })
          : null,
    });
  }

  async get(auth: AuthContext, id: string): Promise<JournalEntry> {
    const record = await this.tracking.findJournalEntry(auth.userId, id);
    if (record === null) {
      throw new NotFoundError('No such journal entry for this user');
    }
    return this.open(auth, record);
  }

  async create(auth: AuthContext, { date, entry }: SaveJournalEntryRequest): Promise<JournalEntry> {
    await this.content.requireNotFuture(auth.userId, date);
    const id = randomUUID();
    const content = await this.content.seal('journal_entries', auth.userId, id, entry);
    await this.tracking.createJournalEntry(auth.userId, { id, entryDate: date, content });
    return this.get(auth, id);
  }

  async replace(
    auth: AuthContext,
    id: string,
    { date, entry }: SaveJournalEntryRequest,
  ): Promise<JournalEntry> {
    await this.content.requireNotFuture(auth.userId, date);
    const content = await this.content.seal('journal_entries', auth.userId, id, entry);
    const isUpdated = await this.tracking.updateJournalEntry(auth.userId, {
      id,
      entryDate: date,
      content,
    });
    if (!isUpdated) {
      throw new NotFoundError('No such journal entry for this user');
    }
    return this.get(auth, id);
  }

  async remove(auth: AuthContext, id: string): Promise<void> {
    if (!(await this.tracking.deleteJournalEntry(auth.userId, id))) {
      throw new NotFoundError('No such journal entry for this user');
    }
  }

  private async open(
    auth: AuthContext,
    { id, entryDate, content, updatedAt }: JournalRecord,
  ): Promise<JournalEntry> {
    return journalEntrySchema.parse({
      id,
      date: entryDate,
      entry: await this.content.open(
        'journal_entries',
        auth.userId,
        id,
        content,
        journalContentSchema,
      ),
      updatedAt: updatedAt.toISOString(),
    });
  }
}
