import { Inject, Injectable } from '@nestjs/common';
import { localDate, type CalendarDate, type UserId } from '@spiritualhealing/domain';
import type { z } from 'zod';
import { ProfilesRepository } from '../accounts/profiles.repository.js';
import { ValidationError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { FIELD_CIPHER, type FieldCipher } from '../infrastructure/encryption/field-cipher.js';

export type TrackingTable = 'mood_checkins' | 'practices' | 'practice_logs' | 'journal_entries';

/** Used until the user has set a time zone in their profile: the product's home market. */
const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

/** What every tracker needs: encrypted content, checked on the way out, and the user's own date. */
@Injectable()
export class TrackingContentService {
  constructor(
    @Inject(FIELD_CIPHER) private readonly cipher: FieldCipher,
    @Inject(ProfilesRepository) private readonly profiles: ProfilesRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  seal(table: TrackingTable, ownerId: UserId, recordId: string, content: object): Promise<Buffer> {
    return this.cipher.encrypt(
      { table, column: 'content', recordId, ownerId },
      JSON.stringify(content),
    );
  }

  async open<Content>(
    table: TrackingTable,
    ownerId: UserId,
    recordId: string,
    content: Buffer,
    schema: z.ZodType<Content>,
  ): Promise<Content> {
    const text = await this.cipher.decrypt(
      { table, column: 'content', recordId, ownerId },
      content,
    );
    return schema.parse(JSON.parse(text));
  }

  async today(userId: UserId): Promise<CalendarDate> {
    const profile = await this.profiles.find(userId);
    return localDate(this.clock.now(), profile?.timeZone ?? DEFAULT_TIME_ZONE);
  }

  /** Trackers record what happened. `YYYY-MM-DD` dates compare correctly as text. */
  async requireNotFuture(userId: UserId, date: CalendarDate): Promise<void> {
    if (date > (await this.today(userId))) {
      throw new ValidationError('The date has not come yet where the user is');
    }
  }
}
