import { Inject, Injectable } from '@nestjs/common';
import { userProfiles, type Database } from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import type { ProfileResponse, UpdateProfileRequest } from '@spiritualhealing/shared';
import { eq } from 'drizzle-orm';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { DATABASE } from '../database/database.module.js';

const PROFILE_COLUMNS = {
  displayName: userProfiles.displayName,
  timeZone: userProfiles.timeZone,
  locale: userProfiles.locale,
} as const;

@Injectable()
export class ProfilesRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async find(userId: UserId): Promise<ProfileResponse | null> {
    const rows = await this.db
      .select(PROFILE_COLUMNS)
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId));
    return rows[0] ?? null;
  }

  /** Creates the profile on first use. Fields left out of `changes` keep their value. */
  async save(userId: UserId, changes: UpdateProfileRequest): Promise<ProfileResponse> {
    const rows = await this.db
      .insert(userProfiles)
      .values({ userId, ...changes })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: { ...changes, updatedAt: this.clock.now() },
      })
      .returning(PROFILE_COLUMNS);
    const saved = rows[0];
    if (saved === undefined) {
      throw new Error('Saving a profile returned no row');
    }
    return saved;
  }
}
