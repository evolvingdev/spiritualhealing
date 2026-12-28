import { Inject, Injectable } from '@nestjs/common';
import {
  practitionerAvailabilityExceptions,
  practitionerWeeklyHours,
  type AvailabilityExceptionKind,
  type Database,
} from '@spiritualhealing/db';
import {
  isWeekday,
  type AvailabilityExceptionId,
  type Interval,
  type UserId,
  type WeeklyHours,
} from '@spiritualhealing/domain';
import { and, asc, count, eq, gt, lt } from 'drizzle-orm';
import { LimitReachedError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { DATABASE } from '../database/database.module.js';
import { lockPractitionerProfile } from './lock-practitioner-profile.js';

/** Current and future ones. Also what keeps the unpaginated list short. */
const MAX_UPCOMING_EXCEPTIONS = 100;

const EXCEPTION_COLUMNS = {
  id: practitionerAvailabilityExceptions.id,
  kind: practitionerAvailabilityExceptions.kind,
  startsAt: practitionerAvailabilityExceptions.startsAt,
  endsAt: practitionerAvailabilityExceptions.endsAt,
} as const;

export interface AvailabilityExceptionRecord extends Interval {
  readonly id: string;
  readonly kind: AvailabilityExceptionKind;
}

/** The database, or a transaction on it. */
export type QueryExecutor = Pick<Database, 'select'>;

export type NewAvailabilityException = Omit<AvailabilityExceptionRecord, 'id'>;

@Injectable()
export class AvailabilityRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Pass the open transaction as `executor` to read inside it. */
  async findWeeklyHours(
    practitionerId: UserId,
    executor: QueryExecutor = this.db,
  ): Promise<WeeklyHours[]> {
    const rows = await executor
      .select({
        weekday: practitionerWeeklyHours.weekday,
        startMinute: practitionerWeeklyHours.startMinute,
        endMinute: practitionerWeeklyHours.endMinute,
      })
      .from(practitionerWeeklyHours)
      .where(eq(practitionerWeeklyHours.practitionerId, practitionerId))
      .orderBy(asc(practitionerWeeklyHours.weekday), asc(practitionerWeeklyHours.startMinute));
    return rows.flatMap(({ weekday, ...minutes }) =>
      isWeekday(weekday) ? [{ weekday, ...minutes }] : [],
    );
  }

  async replaceWeeklyHours(practitionerId: UserId, hours: readonly WeeklyHours[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await lockPractitionerProfile(tx, practitionerId);
      await tx
        .delete(practitionerWeeklyHours)
        .where(eq(practitionerWeeklyHours.practitionerId, practitionerId));
      if (hours.length > 0) {
        await tx
          .insert(practitionerWeeklyHours)
          .values(hours.map((entry) => ({ practitionerId, ...entry })));
      }
    });
  }

  async listUpcomingExceptions(practitionerId: UserId): Promise<AvailabilityExceptionRecord[]> {
    return this.db
      .select(EXCEPTION_COLUMNS)
      .from(practitionerAvailabilityExceptions)
      .where(this.isUpcomingFor(practitionerId))
      .orderBy(
        asc(practitionerAvailabilityExceptions.startsAt),
        asc(practitionerAvailabilityExceptions.id),
      );
  }

  async findExceptionsWithin(
    practitionerId: UserId,
    range: Interval,
    executor: QueryExecutor = this.db,
  ): Promise<AvailabilityExceptionRecord[]> {
    return executor
      .select(EXCEPTION_COLUMNS)
      .from(practitionerAvailabilityExceptions)
      .where(
        and(
          eq(practitionerAvailabilityExceptions.practitionerId, practitionerId),
          gt(practitionerAvailabilityExceptions.endsAt, range.startsAt),
          lt(practitionerAvailabilityExceptions.startsAt, range.endsAt),
        ),
      );
  }

  async addException(
    practitionerId: UserId,
    exception: NewAvailabilityException,
  ): Promise<AvailabilityExceptionRecord> {
    return this.db.transaction(async (tx) => {
      await lockPractitionerProfile(tx, practitionerId);
      const upcoming = await tx
        .select({ total: count() })
        .from(practitionerAvailabilityExceptions)
        .where(this.isUpcomingFor(practitionerId));
      if ((upcoming[0]?.total ?? 0) >= MAX_UPCOMING_EXCEPTIONS) {
        throw new LimitReachedError('The practitioner has the maximum number of exceptions');
      }
      const created = await tx
        .insert(practitionerAvailabilityExceptions)
        .values({ practitionerId, ...exception })
        .returning(EXCEPTION_COLUMNS);
      const record = created[0];
      if (record === undefined) {
        throw new Error('Adding an availability exception returned no row');
      }
      return record;
    });
  }

  /** False when it does not exist or belongs to another practitioner. */
  async removeException(
    practitionerId: UserId,
    exceptionId: AvailabilityExceptionId,
  ): Promise<boolean> {
    const removed = await this.db
      .delete(practitionerAvailabilityExceptions)
      .where(
        and(
          eq(practitionerAvailabilityExceptions.id, exceptionId),
          eq(practitionerAvailabilityExceptions.practitionerId, practitionerId),
        ),
      )
      .returning({ id: practitionerAvailabilityExceptions.id });
    return removed.length > 0;
  }

  private isUpcomingFor(practitionerId: UserId) {
    return and(
      eq(practitionerAvailabilityExceptions.practitionerId, practitionerId),
      gt(practitionerAvailabilityExceptions.endsAt, this.clock.now()),
    );
  }
}
