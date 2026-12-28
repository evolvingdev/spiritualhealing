import { Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query } from '@nestjs/common';
import { parseBookingId, type BookingId } from '@spiritualhealing/domain';
import {
  adminBookingListQuerySchema,
  adminBookingListSchema,
  adminBookingSchema,
  type AdminBooking,
  type AdminBookingList,
  type AdminBookingListQuery,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { CorrelationId } from '../common/http/correlation-id.decorator.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { AdminBookingsService } from './admin-bookings.service.js';

@Controller('admin/bookings')
@RequirePermission('bookings:moderate')
export class AdminBookingsController {
  constructor(@Inject(AdminBookingsService) private readonly bookings: AdminBookingsService) {}

  @Get()
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'List everyone’s bookings (audited)',
    query: adminBookingListQuerySchema,
    status: HttpStatus.OK,
    response: adminBookingListSchema,
  })
  listBookings(
    @CurrentAuth() admin: AuthContext,
    @Query(new ZodValidationPipe(adminBookingListQuerySchema)) query: AdminBookingListQuery,
    @CorrelationId() correlationId: string,
  ): Promise<AdminBookingList> {
    return this.bookings.list(admin, query, correlationId);
  }

  @Post(':bookingId/cancel')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Cancel any booking, with a full refund (audited)',
    status: HttpStatus.OK,
    response: adminBookingSchema,
  })
  cancelBooking(
    @CurrentAuth() admin: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
    @CorrelationId() correlationId: string,
  ): Promise<AdminBooking> {
    return this.bookings.cancel(admin, bookingId, correlationId);
  }
}
