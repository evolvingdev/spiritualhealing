import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { addDays, calculateStreak } from '@spiritualhealing/domain';
import {
  practiceContentSchema,
  practiceListSchema,
  practiceLogContentSchema,
  practiceLogListSchema,
  practiceLogSchema,
  practiceSchema,
  practiceSummarySchema,
  type CreatePracticeLogRequest,
  type Practice,
  type PracticeList,
  type PracticeLog,
  type PracticeLogList,
  type PracticeSummary,
  type SavePracticeRequest,
  type TrackingPageQuery,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { NotFoundError } from '../common/errors/app-error.js';
import { decodeDateCursor, encodeDateCursor } from './date-cursor.js';
import { TrackingContentService } from './tracking-content.service.js';
import {
  TrackingRepository,
  type PracticeLogRecord,
  type PracticeRecord,
} from './tracking.repository.js';

const STREAK_LOOK_BACK_DAYS = 730;

@Injectable()
export class PracticesService {
  constructor(
    @Inject(TrackingRepository) private readonly tracking: TrackingRepository,
    @Inject(TrackingContentService) private readonly content: TrackingContentService,
  ) {}

  async list(auth: AuthContext): Promise<PracticeList> {
    const records = await this.tracking.listPractices(auth.userId);
    const items = await Promise.all(records.map((record) => this.openPractice(auth, record)));
    return practiceListSchema.parse({ items });
  }

  async create(auth: AuthContext, request: SavePracticeRequest): Promise<Practice> {
    const record = await this.sealPractice(auth, randomUUID(), request);
    await this.tracking.createPractice(auth.userId, record);
    return practiceSchema.parse({ id: record.id, ...request });
  }

  async replace(auth: AuthContext, id: string, request: SavePracticeRequest): Promise<Practice> {
    await this.requirePractice(auth, id);
    if (
      !(await this.tracking.updatePractice(auth.userId, await this.sealPractice(auth, id, request)))
    ) {
      throw new NotFoundError('No such practice for this user');
    }
    return practiceSchema.parse({ id, ...request });
  }

  async remove(auth: AuthContext, id: string): Promise<void> {
    if (!(await this.tracking.deletePractice(auth.userId, id))) {
      throw new NotFoundError('No such practice for this user');
    }
  }

  async listLogs(
    auth: AuthContext,
    practiceId: string,
    { cursor, limit }: TrackingPageQuery,
  ): Promise<PracticeLogList> {
    await this.requirePractice(auth, practiceId);
    const found = await this.tracking.listLogs(
      auth.userId,
      practiceId,
      limit + 1,
      decodeDateCursor(cursor),
    );
    const page = found.slice(0, limit);
    const last = page.at(-1);
    return practiceLogListSchema.parse({
      items: await Promise.all(page.map((record) => this.openLog(auth, record))),
      nextCursor:
        found.length > limit && last !== undefined
          ? encodeDateCursor({ date: last.entryDate, id: last.id })
          : null,
    });
  }

  async addLog(
    auth: AuthContext,
    practiceId: string,
    request: CreatePracticeLogRequest,
  ): Promise<PracticeLog> {
    await this.requirePractice(auth, practiceId);
    const { date, durationMinutes, ...content } = request;
    await this.content.requireNotFuture(auth.userId, date);
    const id = randomUUID();
    await this.tracking.addLog(auth.userId, practiceId, {
      id,
      entryDate: date,
      durationMinutes,
      content: await this.content.seal('practice_logs', auth.userId, id, content),
    });
    return practiceLogSchema.parse({ id, ...request });
  }

  async removeLog(auth: AuthContext, practiceId: string, logId: string): Promise<void> {
    if (!(await this.tracking.deleteLog(auth.userId, practiceId, logId))) {
      throw new NotFoundError('No such log for this user');
    }
  }

  async summarize(auth: AuthContext): Promise<PracticeSummary> {
    const today = await this.content.today(auth.userId);
    const [records, totals, dates] = await Promise.all([
      this.tracking.listPractices(auth.userId),
      this.tracking.sumPractices(auth.userId),
      this.tracking.listPracticeDates(auth.userId, addDays(today, -STREAK_LOOK_BACK_DAYS)),
    ]);
    const totalsByPractice = new Map(totals.map((total) => [total.practiceId, total]));
    const datesByPractice = Map.groupBy(dates, ({ practiceId }) => practiceId);
    const items = await Promise.all(
      records.map(async (record) => {
        const { frequency } = await this.openPractice(auth, record);
        const practicedOn = (datesByPractice.get(record.id) ?? []).map(
          ({ entryDate }) => entryDate,
        );
        const streak = calculateStreak(practicedOn, frequency, today);
        const total = totalsByPractice.get(record.id);
        return {
          practiceId: record.id,
          frequency,
          currentStreak: streak.current,
          longestStreak: streak.longest,
          totalSessions: total?.totalSessions ?? 0,
          totalMinutes: total?.totalMinutes ?? 0,
          lastPracticedOn: total?.lastPracticedOn ?? null,
        };
      }),
    );
    return practiceSummarySchema.parse({ items });
  }

  private async requirePractice(auth: AuthContext, id: string): Promise<void> {
    if ((await this.tracking.findPractice(auth.userId, id)) === null) {
      throw new NotFoundError('No such practice for this user');
    }
  }

  private async sealPractice(
    auth: AuthContext,
    id: string,
    { isActive, ...content }: SavePracticeRequest,
  ): Promise<PracticeRecord> {
    return {
      id,
      isActive,
      content: await this.content.seal('practices', auth.userId, id, content),
    };
  }

  private async openPractice(
    auth: AuthContext,
    { id, content, isActive }: PracticeRecord,
  ): Promise<Practice> {
    const opened = await this.content.open(
      'practices',
      auth.userId,
      id,
      content,
      practiceContentSchema,
    );
    return { id, ...opened, isActive };
  }

  private async openLog(auth: AuthContext, record: PracticeLogRecord): Promise<PracticeLog> {
    const { id, entryDate, durationMinutes, content } = record;
    const opened = await this.content.open(
      'practice_logs',
      auth.userId,
      id,
      content,
      practiceLogContentSchema,
    );
    return { id, date: entryDate, durationMinutes, ...opened };
  }
}
