import { Inject, Injectable } from '@nestjs/common';
import type { AuditDetails } from '@spiritualhealing/db';
import { parseUserId, type BookingId } from '@spiritualhealing/domain';
import {
  adminBookingListSchema,
  adminBookingSchema,
  type AdminBooking,
  type AdminBookingList,
  type AdminBookingListQuery,
} from '@spiritualhealing/shared';
import { recordAuditEvent } from '../audit/audit-log.js';
import type { AuthContext } from '../auth/auth-context.js';
import { NotFoundError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { BookingCancellationService } from './booking-cancellation.service.js';
import type { BookingScope } from './booking-store.js';
import { toAdminBooking, toBookingPage, toPageResponse } from './booking-views.js';
import { BookingsRepository } from './bookings.repository.js';

const EVERYONE: BookingScope = { kind: 'everyone' };

/** Admins see every booking, so looking is audited as well as cancelling. */
@Injectable()
export class AdminBookingsService {
  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(BookingCancellationService) private readonly cancellation: BookingCancellationService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list(
    admin: AuthContext,
    query: AdminBookingListQuery,
    correlationId: string,
  ): Promise<AdminBookingList> {
    const clientId = query.clientId === undefined ? null : parseUserId(query.clientId);
    const practitionerId =
      query.practitionerId === undefined ? null : parseUserId(query.practitionerId);
    const details: AuditDetails = {
      period: query.period,
      // Which filters, never whose IDs: `details` outlives the person, unlike `targetUserId`.
      filters:
        [clientId === null ? '' : 'client', practitionerId === null ? '' : 'practitioner']
          .filter((name) => name !== '')
          .join(',') || 'none',
    };
    const page = toBookingPage(query);
    await recordAuditEvent(this.bookings.reads.executor, {
      action: 'admin.bookings_viewed',
      actorUserId: admin.userId,
      targetUserId: clientId ?? practitionerId,
      correlationId,
      details,
    });
    const now = this.clock.now();
    const found = await this.bookings.reads.list(
      {
        kind: 'everyone',
        ...(clientId === null ? {} : { clientId }),
        ...(practitionerId === null ? {} : { practitionerId }),
      },
      page,
      now,
    );
    return adminBookingListSchema.parse(
      toPageResponse(found, query.limit, (booking) => toAdminBooking(booking, now)),
    );
  }

  async cancel(
    admin: AuthContext,
    bookingId: BookingId,
    correlationId: string,
  ): Promise<AdminBooking> {
    await this.cancellation.cancel(EVERYONE, bookingId, 'admin', {
      onCancelled: async (store, booking) => {
        await recordAuditEvent(store.executor, {
          action: 'admin.booking_cancelled',
          actorUserId: admin.userId,
          targetUserId: booking.clientId,
          correlationId,
          details: { bookingId },
        });
      },
    });
    const booking = await this.bookings.reads.find(EVERYONE, bookingId);
    if (booking === null) {
      throw new NotFoundError('No such booking');
    }
    return adminBookingSchema.parse(toAdminBooking(booking, this.clock.now()));
  }
}
