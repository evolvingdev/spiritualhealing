import { Inject, Injectable } from '@nestjs/common';
import { NO_DOUBLE_BOOKING_CONSTRAINT } from '@spiritualhealing/db';
import {
  canReschedule,
  MAX_UNPAID_HOLDS_PER_CLIENT,
  parseServiceId,
  PAYMENT_HOLD_MS,
  REFUND_CUTOFF_MINUTES,
  type BookingId,
  type ServiceId,
  type UserId,
} from '@spiritualhealing/domain';
import {
  clientBookingListSchema,
  clientBookingSchema,
  type BookingListQuery,
  type CancelBookingRequest,
  type ClientBooking,
  type ClientBookingList,
  type CreateBookingRequest,
  type RescheduleBookingRequest,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import {
  IdempotencyKeyReusedError,
  InvalidBookingStateError,
  LimitReachedError,
  NotFoundError,
  ProfileIncompleteError,
  SlotUnavailableError,
  ValidationError,
} from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { violatesConstraint } from '../database/postgres-error.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import {
  DirectoryRepository,
  type BookableServiceRecord,
} from '../practitioners/directory.repository.js';
import { lockPractitionerProfile } from '../practitioners/lock-practitioner-profile.js';
import { BookingCancellationService } from './booking-cancellation.service.js';
import { queueNotification, queueReminders } from './booking-notification.job.js';
import { BookingScheduleService } from './booking-schedule.service.js';
import type { BookingRecord, BookingScope, BookingStore } from './booking-store.js';
import { toBookingPage, toClientBooking, toPageResponse } from './booking-views.js';
import { BookingsRepository } from './bookings.repository.js';
import { holdExpiryJob } from './hold-expiry.job.js';

const MILLISECONDS_PER_MINUTE = 60_000;

interface HoldRequest {
  readonly clientId: UserId;
  readonly serviceId: ServiceId;
  readonly startsAt: Date;
  readonly idempotencyKey: string;
}

@Injectable()
export class ClientBookingsService {
  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(BookingScheduleService) private readonly schedule: BookingScheduleService,
    @Inject(BookingCancellationService) private readonly cancellation: BookingCancellationService,
    @Inject(DirectoryRepository) private readonly directory: DirectoryRepository,
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Holds the slot while the client pays. A repeat with the same key returns the same booking. */
  async create(
    auth: AuthContext,
    { serviceId, startsAt }: CreateBookingRequest,
    idempotencyKey: string,
  ): Promise<ClientBooking> {
    const parsedServiceId = parseServiceId(serviceId);
    if (parsedServiceId === null) {
      throw new ValidationError('serviceId is not a UUID');
    }
    const request: HoldRequest = {
      clientId: auth.userId,
      serviceId: parsedServiceId,
      startsAt: new Date(startsAt),
      idempotencyKey,
    };
    const { id } = await this.refusingDoubleBooking(() =>
      this.bookings.inTransaction((store) => this.hold(store, request)),
    );
    return this.get(auth, id);
  }

  async get(auth: AuthContext, bookingId: BookingId): Promise<ClientBooking> {
    const booking = await this.bookings.reads.find(ownBookings(auth), bookingId);
    if (booking === null) {
      throw new NotFoundError('No such booking for this client');
    }
    return clientBookingSchema.parse(toClientBooking(booking, this.clock.now()));
  }

  async list(auth: AuthContext, query: BookingListQuery): Promise<ClientBookingList> {
    const now = this.clock.now();
    const found = await this.bookings.reads.list(ownBookings(auth), toBookingPage(query), now);
    return clientBookingListSchema.parse(
      toPageResponse(found, query.limit, (booking) => toClientBooking(booking, now)),
    );
  }

  /** Cancels only on what the client was told: paid or not, and how much comes back. */
  async cancel(
    auth: AuthContext,
    bookingId: BookingId,
    expected: CancelBookingRequest,
  ): Promise<ClientBooking> {
    await this.cancellation.cancel(ownBookings(auth), bookingId, 'client', { expected });
    return this.get(auth, bookingId);
  }

  /** Moves the session, keeping its length and price. Asking again for the same time is harmless. */
  async reschedule(
    auth: AuthContext,
    bookingId: BookingId,
    { startsAt }: RescheduleBookingRequest,
  ): Promise<ClientBooking> {
    await this.refusingDoubleBooking(() =>
      this.bookings.inTransaction((store) =>
        this.move(store, ownBookings(auth), bookingId, new Date(startsAt)),
      ),
    );
    return this.get(auth, bookingId);
  }

  private async hold(store: BookingStore, request: HoldRequest): Promise<BookingRecord> {
    const { clientId, serviceId, startsAt, idempotencyKey } = request;
    if (!(await store.lockReadyClient(clientId))) {
      throw new ProfileIncompleteError();
    }
    const previous = await store.findByIdempotencyKey(clientId, idempotencyKey);
    if (previous !== null) {
      if (previous.serviceId !== serviceId || !isSameInstant(previous.startsAt, startsAt)) {
        throw new IdempotencyKeyReusedError();
      }
      return previous;
    }

    const { practitionerId } = await this.requireBookableService(store, serviceId);
    if (practitionerId === clientId) {
      throw new ValidationError('Practitioners cannot book themselves');
    }

    const { timeZone } = await lockPractitionerProfile(store.executor, practitionerId);
    // Read again now that nothing can change: the practitioner may have been hidden, or lost the
    // role, while this request waited for the lock.
    const service = await this.requireBookableService(store, serviceId);
    const { durationMinutes, bufferMinutes } = service;
    const now = this.clock.now();
    await store.expireStaleHolds(practitionerId, now);
    if ((await store.countUnpaidHolds(clientId, now)) >= MAX_UNPAID_HOLDS_PER_CLIENT) {
      throw new LimitReachedError('The client already holds the maximum number of unpaid slots');
    }
    const slot = { practitionerId, timeZone, length: service, startsAt };
    if (!(await this.schedule.isFree(store, slot, now))) {
      throw new SlotUnavailableError('The requested start is not one of the free slots');
    }

    const endsAt = addMinutes(startsAt, durationMinutes);
    const holdExpiresAt = new Date(now.getTime() + PAYMENT_HOLD_MS);
    const booking = await store.insert({
      clientId,
      practitionerId,
      serviceId,
      startsAt,
      endsAt,
      blockedUntil: addMinutes(endsAt, bufferMinutes),
      serviceTitle: service.title,
      priceMinor: service.priceMinor,
      currency: service.currency,
      refundCutoffMinutes: REFUND_CUTOFF_MINUTES,
      holdExpiresAt,
      idempotencyKey,
    });
    await this.jobs.enqueue(
      store.executor,
      holdExpiryJob,
      { bookingId: booking.id },
      { startAfter: holdExpiresAt },
    );
    return booking;
  }

  private async requireBookableService(
    store: BookingStore,
    serviceId: ServiceId,
  ): Promise<BookableServiceRecord> {
    const service = await this.directory.findBookableService(serviceId, store.executor);
    if (service === null) {
      throw new NotFoundError('No such service that can be booked');
    }
    return service;
  }

  private async move(
    store: BookingStore,
    scope: BookingScope,
    bookingId: BookingId,
    startsAt: Date,
  ): Promise<void> {
    // Read first to learn whose lock to take: the practitioner's always comes before the booking's.
    const found = await store.find(scope, bookingId);
    if (found === null) {
      throw new NotFoundError('No such booking for this client');
    }
    const { practitionerId } = found;
    if (practitionerId === null) {
      throw new InvalidBookingStateError('The practitioner’s account no longer exists');
    }
    const { timeZone } = await lockPractitionerProfile(store.executor, practitionerId);
    const booking = await store.lock(scope, bookingId);
    if (booking === null) {
      throw new NotFoundError('No such booking for this client');
    }
    if (booking.status === 'confirmed' && isSameInstant(booking.startsAt, startsAt)) {
      return;
    }
    const now = this.clock.now();
    if (!canReschedule(booking, now)) {
      throw new InvalidBookingStateError('This booking can no longer be rescheduled');
    }
    await store.expireStaleHolds(practitionerId, now);
    const durationMinutes = minutesBetween(booking.startsAt, booking.endsAt);
    const bufferMinutes = minutesBetween(booking.endsAt, booking.blockedUntil);
    const slot = {
      practitionerId,
      timeZone,
      length: { durationMinutes, bufferMinutes },
      startsAt,
      except: bookingId,
    };
    if (!(await this.schedule.isFree(store, slot, now))) {
      throw new SlotUnavailableError('The requested start is not one of the free slots');
    }
    const endsAt = addMinutes(startsAt, durationMinutes);
    const moved = await store.update(
      bookingId,
      {
        startsAt,
        endsAt,
        blockedUntil: addMinutes(endsAt, bufferMinutes),
        rescheduleCount: booking.rescheduleCount + 1,
      },
      now,
    );
    await queueNotification(this.jobs, store, moved, 'rescheduled');
    await queueReminders(this.jobs, store, moved, now);
  }

  /** The database has the last word on double-booking; this turns its refusal into a clear answer. */
  private async refusingDoubleBooking<Result>(work: () => Promise<Result>): Promise<Result> {
    try {
      return await work();
    } catch (error) {
      if (violatesConstraint(error, NO_DOUBLE_BOOKING_CONSTRAINT)) {
        throw new SlotUnavailableError('The exclusion constraint refused an overlapping booking');
      }
      throw error;
    }
  }
}

function ownBookings(auth: AuthContext): BookingScope {
  return { kind: 'client', clientId: auth.userId };
}

function isSameInstant(a: Date, b: Date): boolean {
  return a.getTime() === b.getTime();
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MILLISECONDS_PER_MINUTE);
}

function minutesBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / MILLISECONDS_PER_MINUTE;
}
