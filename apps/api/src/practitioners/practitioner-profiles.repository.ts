import { Inject, Injectable } from '@nestjs/common';
import {
  practitionerAvailabilityExceptions,
  practitionerProfiles,
  practitionerServices,
  practitionerWeeklyHours,
  type Database,
  type PractitionerProfileStatus,
} from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import type { SavePractitionerProfileRequest } from '@spiritualhealing/shared';
import { and, count, eq, exists, gt, or, sql } from 'drizzle-orm';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { DATABASE } from '../database/database.module.js';

export interface PractitionerProfileRecord extends SavePractitionerProfileRequestColumns {
  readonly slug: string;
  readonly status: PractitionerProfileStatus;
  readonly suspendedAt: Date | null;
  readonly activeServiceCount: number;
  readonly hasAvailability: boolean;
}

/** As stored: the lists are plain text until the response schema checks them. */
type SavePractitionerProfileRequestColumns = Omit<SavePractitionerProfileRequest, 'languages'> & {
  readonly languages: string[];
};

@Injectable()
export class PractitionerProfilesRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async find(userId: UserId): Promise<PractitionerProfileRecord | null> {
    const activeServices = this.db
      .select({ total: count() })
      .from(practitionerServices)
      .where(
        and(
          eq(practitionerServices.practitionerId, practitionerProfiles.userId),
          eq(practitionerServices.isActive, true),
        ),
      );
    const weeklyHours = this.db
      .select({ one: sql`1` })
      .from(practitionerWeeklyHours)
      .where(eq(practitionerWeeklyHours.practitionerId, practitionerProfiles.userId));
    const upcomingExtraHours = this.db
      .select({ one: sql`1` })
      .from(practitionerAvailabilityExceptions)
      .where(
        and(
          eq(practitionerAvailabilityExceptions.practitionerId, practitionerProfiles.userId),
          eq(practitionerAvailabilityExceptions.kind, 'extra_hours'),
          gt(practitionerAvailabilityExceptions.endsAt, this.clock.now()),
        ),
      );
    const rows = await this.db
      .select({
        slug: practitionerProfiles.slug,
        displayName: practitionerProfiles.displayName,
        headline: practitionerProfiles.headline,
        bio: practitionerProfiles.bio,
        languages: practitionerProfiles.languages,
        specialities: practitionerProfiles.specialities,
        timeZone: practitionerProfiles.timeZone,
        meetingUrl: practitionerProfiles.meetingUrl,
        status: practitionerProfiles.status,
        suspendedAt: practitionerProfiles.suspendedAt,
        activeServiceCount: sql<number>`(${activeServices})`.mapWith(Number),
        hasAvailability: sql<boolean>`${or(exists(weeklyHours), exists(upcomingExtraHours))}`,
      })
      .from(practitionerProfiles)
      .where(eq(practitionerProfiles.userId, userId));
    return rows[0] ?? null;
  }

  /** `newSlug` is used only when the profile is created; afterwards the address never changes. */
  async save(
    userId: UserId,
    newSlug: string,
    profile: SavePractitionerProfileRequest,
  ): Promise<void> {
    await this.db
      .insert(practitionerProfiles)
      .values({ userId, slug: newSlug, ...profile })
      .onConflictDoUpdate({
        target: practitionerProfiles.userId,
        set: { ...profile, updatedAt: this.clock.now() },
      });
  }

  async setStatus(userId: UserId, status: PractitionerProfileStatus): Promise<void> {
    await this.db
      .update(practitionerProfiles)
      .set({ status, updatedAt: this.clock.now() })
      .where(eq(practitionerProfiles.userId, userId));
  }
}
