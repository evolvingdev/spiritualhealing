import { Inject, Injectable } from '@nestjs/common';
import { isUuid, type UserId } from '@spiritualhealing/domain';
import {
  exportPageSchema,
  journalContentSchema,
  moodCheckinSchema,
  practiceContentSchema,
  practiceLogContentSchema,
  type ExportPage,
  type ExportPageQuery,
  type ExportSection,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { ValidationError } from '../common/errors/app-error.js';
import { FIELD_CIPHER, type FieldCipher } from '../infrastructure/encryption/field-cipher.js';
import { TrackingContentService } from '../tracking/tracking-content.service.js';
import { DataExportRepository } from './data-export.repository.js';

interface SectionPage {
  readonly items: readonly object[];
  readonly nextCursor: string | null;
}

/** Reads up to `limit` records after `cursor`. */
type SectionReader = (userId: UserId, limit: number, cursor: string | null) => Promise<SectionPage>;

/**
 * Everything a person can take with them (ADR 0016). Session notes are left out until a lawyer
 * has decided whether clients are entitled to them (ADR 0024).
 */
@Injectable()
export class DataExportService {
  constructor(
    @Inject(DataExportRepository) private readonly records: DataExportRepository,
    @Inject(TrackingContentService) private readonly tracking: TrackingContentService,
    @Inject(FIELD_CIPHER) private readonly cipher: FieldCipher,
  ) {}

  private readonly readers: Readonly<Record<ExportSection, SectionReader>> = {
    account: async (userId) => single(await this.records.readAccount(userId)),
    practitioner: async (userId) => single(await this.records.readPractitioner(userId)),
    bookings: async (userId, limit, cursor) =>
      paged(await this.records.listBookings(userId, limit + 1, cursor), limit, ({ id }) => id),
    intakes: async (userId, limit, cursor) => {
      const found = await this.records.listIntakes(userId, limit + 1, cursor);
      return this.opened(
        paged(found, limit, ({ id }) => id),
        async ({ id, content, updatedAt }) => ({
          bookingId: id,
          content: await this.cipher.decrypt(
            { table: 'session_intakes', column: 'content', recordId: id, ownerId: userId },
            content,
          ),
          updatedAt,
        }),
      );
    },
    mood: async (userId, limit, cursor) => {
      const found = await this.records.listMood(userId, limit + 1, cursor);
      return this.opened(
        paged(found, limit, ({ date }) => date),
        async ({ date, content }) => ({
          date,
          ...(await this.tracking.open('mood_checkins', userId, date, content, moodCheckinSchema)),
        }),
      );
    },
    practices: async (userId, limit, cursor) => {
      const found = await this.records.listPractices(userId, limit + 1, cursor);
      return this.opened(
        paged(found, limit, ({ id }) => id),
        async ({ id, content, isActive }) => ({
          id,
          isActive,
          ...(await this.tracking.open('practices', userId, id, content, practiceContentSchema)),
        }),
      );
    },
    practice_logs: async (userId, limit, cursor) => {
      const found = await this.records.listPracticeLogs(userId, limit + 1, cursor);
      return this.opened(
        paged(found, limit, ({ id }) => id),
        async ({ id, content, ...log }) => ({
          id,
          ...log,
          ...(await this.tracking.open(
            'practice_logs',
            userId,
            id,
            content,
            practiceLogContentSchema,
          )),
        }),
      );
    },
    journal: async (userId, limit, cursor) => {
      const found = await this.records.listJournal(userId, limit + 1, cursor);
      return this.opened(
        paged(found, limit, ({ id }) => id),
        async ({ id, date, content }) => ({
          id,
          date,
          entry: await this.tracking.open(
            'journal_entries',
            userId,
            id,
            content,
            journalContentSchema,
          ),
        }),
      );
    },
  };

  async read(
    auth: AuthContext,
    section: ExportSection,
    query: ExportPageQuery,
    correlationId: string,
  ): Promise<ExportPage> {
    const { limit } = query;
    const cursor = query.cursor ?? null;
    if (cursor !== null && isUuid(cursor) === (section === 'mood')) {
      throw new ValidationError('The cursor belongs to another section');
    }
    if (cursor === null) {
      await this.records.recordExport({
        action: 'account.data_exported',
        actorUserId: auth.userId,
        targetUserId: auth.userId,
        correlationId,
        details: { section },
      });
    }
    const { items, nextCursor } = await this.readers[section](auth.userId, limit, cursor);
    return exportPageSchema.parse({ section, items: items.map(toJson), nextCursor });
  }

  private async opened<Row>(
    { items, nextCursor }: { readonly items: readonly Row[]; readonly nextCursor: string | null },
    open: (row: Row) => Promise<object>,
  ): Promise<SectionPage> {
    return { items: await Promise.all(items.map(open)), nextCursor };
  }
}

function single(record: object | null): SectionPage {
  return { items: record === null ? [] : [record], nextCursor: null };
}

function paged<Row extends object>(
  found: readonly Row[],
  limit: number,
  cursorOf: (row: Row) => string,
): { readonly items: readonly Row[]; readonly nextCursor: string | null } {
  const items = found.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: found.length > limit && last !== undefined ? cursorOf(last) : null };
}

/** Turns dates into ISO text, exactly as the response would. */
function toJson(record: object): unknown {
  return JSON.parse(JSON.stringify(record));
}
