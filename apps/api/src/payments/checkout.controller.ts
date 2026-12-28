import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post } from '@nestjs/common';
import { parseBookingId, type BookingId } from '@spiritualhealing/domain';
import {
  clientBookingSchema,
  paymentCheckoutSchema,
  receiptSchema,
  verifyPaymentRequestSchema,
  type ClientBooking,
  type PaymentCheckout,
  type Receipt,
  type VerifyPaymentRequest,
} from '@spiritualhealing/shared';
import { ZodValidationPipe } from 'nestjs-zod';
import { ACCOUNT_RATE_LIMITS } from '../auth/account-rate-limit.guard.js';
import type { AuthContext } from '../auth/auth-context.js';
import { AccountRateLimit, CurrentAuth, RequirePermission } from '../auth/decorators.js';
import { ParseIdPipe } from '../common/http/parse-id.pipe.js';
import { ApiContract } from '../common/openapi/api-contract.js';
import { CheckoutService } from './checkout.service.js';

/** Paying for the calling client's own booking. No amount is ever taken from the request. */
@Controller('bookings/:bookingId')
@RequirePermission('bookings:manage-own')
export class CheckoutController {
  constructor(@Inject(CheckoutService) private readonly checkout: CheckoutService) {}

  @Post('payment')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Get what the browser needs to open the Razorpay checkout',
    status: HttpStatus.OK,
    response: paymentCheckoutSchema,
  })
  startPayment(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
  ): Promise<PaymentCheckout> {
    return this.checkout.start(auth, bookingId);
  }

  @Post('payment/verify')
  @HttpCode(HttpStatus.OK)
  @AccountRateLimit(ACCOUNT_RATE_LIMITS.standard)
  @ApiContract({
    summary: 'Check the checkout’s result, and return the booking as it now stands',
    body: verifyPaymentRequestSchema,
    status: HttpStatus.OK,
    response: clientBookingSchema,
  })
  verifyPayment(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
    @Body(new ZodValidationPipe(verifyPaymentRequestSchema)) body: VerifyPaymentRequest,
  ): Promise<ClientBooking> {
    return this.checkout.verify(auth, bookingId, body);
  }

  @Get('receipt')
  @ApiContract({
    summary: 'Read the receipt for a paid booking',
    status: HttpStatus.OK,
    response: receiptSchema,
  })
  getReceipt(
    @CurrentAuth() auth: AuthContext,
    @Param('bookingId', new ParseIdPipe(parseBookingId)) bookingId: BookingId,
  ): Promise<Receipt> {
    return this.checkout.getReceipt(auth, bookingId);
  }
}
