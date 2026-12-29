import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { parseBookingId, type BookingId } from '@spiritualhealing/domain';
import {
  bookingListQuerySchema,
  clientBookingListSchema,
  clientBookingSchema,
  cancelBookingRequestSchema,
  createBookingRequestSchema,
  rescheduleBookingRequestSchema,
  type BookingListQuery,
  type CancelBookingRequest,
  type ClientBooking,
  type ClientBookingList,
  type CreateBookingRequest,
  type RescheduleBookingRequest,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { IdempotencyKey } from '../common/http/idempotency-key.decorator.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { ClientBookingsService } from './client-bookings.service.js';

/** The calling client's own bookings. Anyone else's answer 404. */
@Controller('bookings')
@RequirePermission('bookings:manage-own')
export class ClientBookingsController {
  constructor(@Inject(ClientBookingsService) private readonly bookings: ClientBookingsService) {}

  @Post()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Hold a free slot for 15 minutes while you pay',
    body: createBookingRequestSchema,
    requiresIdempotencyKey: true,
    status: HttpStatus.CREATED,
    response: clientBookingSchema,
  })
  createBooking(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createBookingRequestSchema)) body: CreateBookingRequest,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<ClientBooking> {
    return this.bookings.create(auth, body, idempotencyKey);
  }

  @Get()
  @ApiContract({
    summary: 'List your bookings',
    query: bookingListQuerySchema,
    status: HttpStatus.OK,
    response: clientBookingListSchema,
  })
  listBookings(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(bookingListQuerySchema)) query: BookingListQuery,
  ): Promise<ClientBookingList> {
    return this.bookings.list(auth, query);
  }

  @Get(':bookingId')
  @ApiContract({
    summary: 'Read one of your bookings',
    status: HttpStatus.OK,
    response: clientBookingSchema,
  })
  getBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
  ): Promise<ClientBooking> {
    return this.bookings.get(auth, bookingId);
  }

  @Post(':bookingId/cancel')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Cancel a booking (refunded in full up to 24 hours before)',
    body: cancelBookingRequestSchema,
    status: HttpStatus.OK,
    response: clientBookingSchema,
  })
  cancelBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
    @Body(new ZodValidationPipe(cancelBookingRequestSchema)) body: CancelBookingRequest,
  ): Promise<ClientBooking> {
    return this.bookings.cancel(auth, bookingId, body);
  }

  @Post(':bookingId/reschedule')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Move a booking to another free slot (once, up to 24 hours before)',
    body: rescheduleBookingRequestSchema,
    status: HttpStatus.OK,
    response: clientBookingSchema,
  })
  rescheduleBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
    @Body(new ZodValidationPipe(rescheduleBookingRequestSchema)) body: RescheduleBookingRequest,
  ): Promise<ClientBooking> {
    return this.bookings.reschedule(auth, bookingId, body);
  }
}
