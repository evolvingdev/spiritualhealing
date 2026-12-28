import { Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query } from '@nestjs/common';
import { parseBookingId, type BookingId } from '@spiritualhealing/domain';
import {
  bookingListQuerySchema,
  practitionerBookingListSchema,
  practitionerBookingSchema,
  type BookingListQuery,
  type PractitionerBooking,
  type PractitionerBookingList,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { PractitionerBookingsService } from './practitioner-bookings.service.js';

/** Paid bookings with the calling practitioner. Anyone else's, and unpaid ones, answer 404. */
@Controller('practitioner/bookings')
@RequirePermission('practice:manage-own')
export class PractitionerBookingsController {
  constructor(
    @Inject(PractitionerBookingsService) private readonly bookings: PractitionerBookingsService,
  ) {}

  @Get()
  @ApiContract({
    summary: 'List bookings with you',
    query: bookingListQuerySchema,
    status: HttpStatus.OK,
    response: practitionerBookingListSchema,
  })
  listBookings(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(bookingListQuerySchema)) query: BookingListQuery,
  ): Promise<PractitionerBookingList> {
    return this.bookings.list(auth, query);
  }

  @Get(':bookingId')
  @ApiContract({
    summary: 'Read a booking with you',
    status: HttpStatus.OK,
    response: practitionerBookingSchema,
  })
  getBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
  ): Promise<PractitionerBooking> {
    return this.bookings.get(auth, bookingId);
  }

  @Post(':bookingId/cancel')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Cancel a booking with you (the client is refunded in full)',
    status: HttpStatus.OK,
    response: practitionerBookingSchema,
  })
  cancelBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
  ): Promise<PractitionerBooking> {
    return this.bookings.cancel(auth, bookingId);
  }
}
