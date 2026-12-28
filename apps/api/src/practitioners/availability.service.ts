import { Inject, Injectable } from '@nestjs/common';
import {
  hasOverlappingHours,
  type AvailabilityExceptionId,
  type WeeklyHours,
} from '@spiritualhealing/domain';
import {
  availabilityExceptionListSchema,
  availabilityExceptionSchema,
  minuteOfDay,
  timeOfDay,
  weeklyAvailabilitySchema,
  type AvailabilityExceptionList,
  type AvailabilityExceptionResponse,
  type CreateAvailabilityExceptionRequest,
  type WeeklyAvailability,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { NotFoundError, ValidationError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import {
  AvailabilityRepository,
  type AvailabilityExceptionRecord,
} from './availability.repository.js';

/** When a practitioner can be booked, managed by that practitioner. */
@Injectable()
export class AvailabilityService {
  constructor(
    @Inject(AvailabilityRepository) private readonly availability: AvailabilityRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async getWeeklyHours(auth: AuthContext): Promise<WeeklyAvailability> {
    return describeWeeklyHours(await this.availability.findWeeklyHours(auth.userId));
  }

  async replaceWeeklyHours(
    auth: AuthContext,
    { weeklyHours }: WeeklyAvailability,
  ): Promise<WeeklyAvailability> {
    const hours = weeklyHours.map(({ weekday, start, end }) => ({
      weekday,
      startMinute: minuteOfDay(start),
      endMinute: minuteOfDay(end),
    }));
    if (hasOverlappingHours(hours)) {
      throw new ValidationError('Weekly hours overlap');
    }
    await this.availability.replaceWeeklyHours(auth.userId, hours);
    return this.getWeeklyHours(auth);
  }

  async listExceptions(auth: AuthContext): Promise<AvailabilityExceptionList> {
    const exceptions = await this.availability.listUpcomingExceptions(auth.userId);
    return availabilityExceptionListSchema.parse({ items: exceptions.map(toResponse) });
  }

  async addException(
    auth: AuthContext,
    { kind, startsAt, endsAt }: CreateAvailabilityExceptionRequest,
  ): Promise<AvailabilityExceptionResponse> {
    const exception = { kind, startsAt: new Date(startsAt), endsAt: new Date(endsAt) };
    if (exception.endsAt <= this.clock.now()) {
      throw new ValidationError('The exception is already over');
    }
    const added = await this.availability.addException(auth.userId, exception);
    return availabilityExceptionSchema.parse(toResponse(added));
  }

  async removeException(auth: AuthContext, exceptionId: AvailabilityExceptionId): Promise<void> {
    if (!(await this.availability.removeException(auth.userId, exceptionId))) {
      throw new NotFoundError('No such exception for this practitioner');
    }
  }
}

function describeWeeklyHours(hours: readonly WeeklyHours[]): WeeklyAvailability {
  return weeklyAvailabilitySchema.parse({
    weeklyHours: hours.map(({ weekday, startMinute, endMinute }) => ({
      weekday,
      start: timeOfDay(startMinute),
      end: timeOfDay(endMinute),
    })),
  });
}

function toResponse(record: AvailabilityExceptionRecord): AvailabilityExceptionResponse {
  return {
    id: record.id,
    kind: record.kind,
    startsAt: record.startsAt.toISOString(),
    endsAt: record.endsAt.toISOString(),
  };
}
