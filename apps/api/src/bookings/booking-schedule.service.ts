import { Inject, Injectable } from '@nestjs/common';
import {
  findSlots,
  isOfferedSlot,
  REFUND_CUTOFF_MINUTES,
  type Availability,
  type BookingId,
  type Interval,
  type ServiceId,
  type SessionLength,
  type UserId,
} from '@spiritualhealing/domain';
import { slotsResponseSchema, type SlotsQuery, type SlotsResponse } from '@spiritualhealing/shared';
import { NotFoundError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { AvailabilityRepository } from '../practitioners/availability.repository.js';
import { DirectoryService } from '../practitioners/directory.service.js';
import { ServiceCatalogRepository } from '../practitioners/service-catalog.repository.js';
import type { BookingStore } from './booking-store.js';
import { BookingsRepository } from './bookings.repository.js';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export interface SlotRequest {
  readonly practitionerId: UserId;
  readonly timeZone: string;
  readonly length: SessionLength;
  readonly startsAt: Date;
  /** The booking being moved, which must not stand in its own way. */
  readonly except?: BookingId;
}

/** When a practitioner is free: their hours, less time off and existing bookings. */
@Injectable()
export class BookingScheduleService {
  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(DirectoryService) private readonly directory: DirectoryService,
    @Inject(ServiceCatalogRepository) private readonly catalog: ServiceCatalogRepository,
    @Inject(AvailabilityRepository) private readonly availability: AvailabilityRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async listSlots(
    slug: string,
    serviceId: ServiceId,
    { from, to }: SlotsQuery,
  ): Promise<SlotsResponse> {
    const practitioner = await this.directory.require(slug);
    const range: Interval = { startsAt: new Date(from), endsAt: new Date(to) };
    const now = this.clock.now();
    const [services, availability] = await Promise.all([
      this.catalog.listActive(practitioner.userId),
      this.readAvailability(
        this.bookings.reads,
        practitioner.userId,
        practitioner.timeZone,
        range,
        now,
      ),
    ]);
    const service = services.find(({ id }) => id === serviceId);
    if (service === undefined) {
      throw new NotFoundError('No such active service for this practitioner');
    }
    return slotsResponseSchema.parse({
      timeZone: practitioner.timeZone,
      slots: findSlots(availability, service, range, now).map(({ startsAt, endsAt }) => ({
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      })),
      refundCutoffMinutes: REFUND_CUTOFF_MINUTES,
    });
  }

  /** Reads inside `store`'s transaction. Hold the practitioner's lock, so the answer stays true. */
  async isFree(store: BookingStore, request: SlotRequest, now: Date): Promise<boolean> {
    const { practitionerId, timeZone, length, startsAt, except } = request;
    const range = { startsAt, endsAt: startsAt };
    const availability = await this.readAvailability(
      store,
      practitionerId,
      timeZone,
      range,
      now,
      except,
    );
    return isOfferedSlot(availability, length, startsAt, now);
  }

  private async readAvailability(
    store: BookingStore,
    practitionerId: UserId,
    timeZone: string,
    range: Interval,
    now: Date,
    except?: BookingId,
  ): Promise<Availability> {
    // A session starting at the very end of the range still has to end, with its buffer.
    const relevant = {
      startsAt: range.startsAt,
      endsAt: new Date(range.endsAt.getTime() + MILLISECONDS_PER_DAY),
    };
    const [weeklyHours, exceptions, busyTimes] = await Promise.all([
      this.availability.findWeeklyHours(practitionerId, store.executor),
      this.availability.findExceptionsWithin(practitionerId, relevant, store.executor),
      store.findBusyTimes(practitionerId, relevant, now, except),
    ]);
    return {
      timeZone,
      weeklyHours,
      extraHours: exceptions.filter(({ kind }) => kind === 'extra_hours'),
      unavailable: [...exceptions.filter(({ kind }) => kind === 'time_off'), ...busyTimes],
    };
  }
}
