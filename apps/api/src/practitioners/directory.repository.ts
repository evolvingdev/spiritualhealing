import { Inject, Injectable } from '@nestjs/common';
import {
  practitionerProfiles,
  practitionerServices,
  userRoles,
  type Database,
} from '@spiritualhealing/db';
import { parseUserId, type ServiceId, type UserId } from '@spiritualhealing/domain';
import { and, asc, eq, exists, gt, isNull, sql } from 'drizzle-orm';
import { DATABASE } from '../database/database.module.js';

const SUMMARY_COLUMNS = {
  slug: practitionerProfiles.slug,
  displayName: practitionerProfiles.displayName,
  headline: practitionerProfiles.headline,
  languages: practitionerProfiles.languages,
  specialities: practitionerProfiles.specialities,
} as const;

export interface PractitionerSummaryRecord {
  readonly slug: string;
  readonly displayName: string;
  readonly headline: string;
  readonly languages: string[];
  readonly specialities: string[];
}

export interface VisiblePractitionerRecord extends PractitionerSummaryRecord {
  /** Internal: never part of a public response. */
  readonly userId: UserId;
  readonly bio: string;
  readonly timeZone: string;
}

/** Everything a booking copies from the service it is for. */
export interface BookableServiceRecord {
  readonly practitionerId: UserId;
  readonly title: string;
  readonly durationMinutes: number;
  readonly bufferMinutes: number;
  readonly priceMinor: number;
  readonly currency: string;
}

/** What the public may see. Every query here goes through `isVisible`. */
@Injectable()
export class DirectoryRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(limit: number, afterSlug?: string): Promise<PractitionerSummaryRecord[]> {
    return this.db
      .select(SUMMARY_COLUMNS)
      .from(practitionerProfiles)
      .where(
        and(
          this.isVisible(),
          afterSlug === undefined ? undefined : gt(practitionerProfiles.slug, afterSlug),
        ),
      )
      .orderBy(asc(practitionerProfiles.slug))
      .limit(limit);
  }

  async findBySlug(slug: string): Promise<VisiblePractitionerRecord | null> {
    const rows = await this.db
      .select({
        ...SUMMARY_COLUMNS,
        userId: practitionerProfiles.userId,
        bio: practitionerProfiles.bio,
        timeZone: practitionerProfiles.timeZone,
      })
      .from(practitionerProfiles)
      .where(and(this.isVisible(), eq(practitionerProfiles.slug, slug)));
    const row = rows[0];
    const userId = row === undefined ? null : parseUserId(row.userId);
    return row === undefined || userId === null ? null : { ...row, userId };
  }

  /** Null unless the service is active and its practitioner visible. */
  async findBookableService(
    serviceId: ServiceId,
    executor: Pick<Database, 'select'>,
  ): Promise<BookableServiceRecord | null> {
    const rows = await executor
      .select({
        practitionerId: practitionerServices.practitionerId,
        title: practitionerServices.title,
        durationMinutes: practitionerServices.durationMinutes,
        bufferMinutes: practitionerServices.bufferMinutes,
        priceMinor: practitionerServices.priceMinor,
        currency: practitionerServices.currency,
      })
      .from(practitionerServices)
      .innerJoin(
        practitionerProfiles,
        eq(practitionerProfiles.userId, practitionerServices.practitionerId),
      )
      .where(
        and(
          eq(practitionerServices.id, serviceId),
          eq(practitionerServices.isActive, true),
          this.isVisible(),
        ),
      );
    const row = rows[0];
    const practitionerId = row === undefined ? null : parseUserId(row.practitionerId);
    return row === undefined || practitionerId === null ? null : { ...row, practitionerId };
  }

  /** Published, not suspended, and still a practitioner. */
  private isVisible() {
    const practitionerRole = this.db
      .select({ one: sql`1` })
      .from(userRoles)
      .where(
        and(eq(userRoles.userId, practitionerProfiles.userId), eq(userRoles.role, 'practitioner')),
      );
    return and(
      eq(practitionerProfiles.status, 'published'),
      isNull(practitionerProfiles.suspendedAt),
      exists(practitionerRole),
    );
  }
}
