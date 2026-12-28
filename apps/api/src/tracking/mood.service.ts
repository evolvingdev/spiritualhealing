import { Inject, Injectable } from '@nestjs/common';
import type { CalendarDate, UserId } from '@spiritualhealing/domain';
import {
  moodCheckinSchema,
  moodEntryListSchema,
  moodEntrySchema,
  type MoodCheckin,
  type MoodEntry,
  type MoodEntryList,
  type MoodRangeQuery,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { NotFoundError } from '../common/errors/app-error.js';
import { TrackingContentService } from './tracking-content.service.js';
import { TrackingRepository } from './tracking.repository.js';

@Injectable()
export class MoodService {
  constructor(
    @Inject(TrackingRepository) private readonly tracking: TrackingRepository,
    @Inject(TrackingContentService) private readonly content: TrackingContentService,
  ) {}

  async list(auth: AuthContext, { from, to }: MoodRangeQuery): Promise<MoodEntryList> {
    const records = await this.tracking.listMood(auth.userId, from, to);
    const items = await Promise.all(
      records.map(async ({ entryDate, content }) => ({
        date: entryDate,
        ...(await this.content.open(
          'mood_checkins',
          recordIdOf(auth.userId, entryDate),
          content,
          moodCheckinSchema,
        )),
      })),
    );
    return moodEntryListSchema.parse({ items });
  }

  /** One check-in per day: saving again replaces it. */
  async save(auth: AuthContext, date: CalendarDate, checkin: MoodCheckin): Promise<MoodEntry> {
    const { userId } = auth;
    await this.content.requireNotFuture(userId, date);
    const sealed = await this.content.seal('mood_checkins', recordIdOf(userId, date), checkin);
    await this.tracking.saveMood(userId, date, sealed);
    return moodEntrySchema.parse({ date, ...checkin });
  }

  async remove(auth: AuthContext, date: CalendarDate): Promise<void> {
    if (!(await this.tracking.deleteMood(auth.userId, date))) {
      throw new NotFoundError('No check-in on that day');
    }
  }
}

/** The table has no ID of its own: a check-in is identified by its owner and its day. */
function recordIdOf(userId: UserId, date: CalendarDate): string {
  return `${userId}/${date}`;
}
