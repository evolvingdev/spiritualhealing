import { Inject, Injectable } from '@nestjs/common';
import type { BookingId } from '@spiritualhealing/domain';
import {
  practitionerBookingListSchema,
  practitionerBookingSchema,
  type BookingListQuery,
  type PractitionerBooking,
  type PractitionerBookingList,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import { NotFoundError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { BookingCancellationService } from './booking-cancellation.service.js';
import type { BookingScope } from './booking-store.js';
import { toBookingPage, toPageResponse, toPractitionerBooking } from './booking-views.js';
import { BookingsRepository } from './bookings.repository.js';

@Injectable()
export class PractitionerBookingsService {
  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(BookingCancellationService) private readonly cancellation: BookingCancellationService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async get(auth: AuthContext, bookingId: BookingId): Promise<PractitionerBooking> {
    const booking = await this.bookings.reads.find(ownBookings(auth), bookingId);
    if (booking === null) {
      throw new NotFoundError('No such booking for this practitioner');
    }
    return practitionerBookingSchema.parse(toPractitionerBooking(booking, this.clock.now()));
  }

  async list(auth: AuthContext, query: BookingListQuery): Promise<PractitionerBookingList> {
    const now = this.clock.now();
    const found = await this.bookings.reads.list(ownBookings(auth), toBookingPage(query), now);
    return practitionerBookingListSchema.parse(
      toPageResponse(found, query.limit, (booking) => toPractitionerBooking(booking, now)),
    );
  }

  async cancel(auth: AuthContext, bookingId: BookingId): Promise<PractitionerBooking> {
    await this.cancellation.cancel(ownBookings(auth), bookingId, 'practitioner');
    return this.get(auth, bookingId);
  }
}

function ownBookings(auth: AuthContext): BookingScope {
  return { kind: 'practitioner', practitionerId: auth.userId };
}
