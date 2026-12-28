import { Inject, Injectable } from '@nestjs/common';
import { currentStatus, type BookingId } from '@spiritualhealing/domain';
import {
  paymentCheckoutSchema,
  receiptSchema,
  type ClientBooking,
  type PaymentCheckout,
  type Receipt,
  type VerifyPaymentRequest,
} from '@spiritualhealing/shared';
import type { AuthContext } from '../auth/auth-context.js';
import type { BookingDetails, BookingScope } from '../bookings/booking-store.js';
import { BookingsRepository } from '../bookings/bookings.repository.js';
import { ClientBookingsService } from '../bookings/client-bookings.service.js';
import {
  InvalidBookingStateError,
  NotFoundError,
  PaymentVerificationError,
  ServiceUnavailableError,
} from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { APP_CONFIG, type AppConfig, type PaymentsConfig } from '../config/app-config.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
} from '../infrastructure/razorpay/payment-provider.js';
import { isValidCheckoutSignature } from '../infrastructure/razorpay/razorpay-signatures.js';
import { PaymentStore, type PaymentRecord } from './payment-store.js';
import { paymentSyncJob, PaymentSyncService } from './payment-sync.service.js';

const RECEIPT_NUMBER_PREFIX = 'SPR-';
const RECEIPT_NUMBER_DIGITS = 6;
/** One last look just before the hold ends, in case the webhook is late. */
const FINAL_CHECK_BEFORE_HOLD_ENDS_MS = 10_000;

/** Paying for a booking, as the client who made it. */
@Injectable()
export class CheckoutService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(ClientBookingsService) private readonly clientBookings: ClientBookingsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    @Inject(PaymentSyncService) private readonly paymentSync: PaymentSyncService,
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Repeating it returns the same order: a booking has one payment, and a payment one order. */
  async start(auth: AuthContext, bookingId: BookingId): Promise<PaymentCheckout> {
    const { keyId, commissionBps } = this.requireConfig();
    const { payment, holdExpiresAt } = await this.bookings.inTransaction(async (store) => {
      const booking = await store.lock(ownBookings(auth), bookingId);
      if (booking === null) {
        throw new NotFoundError('No such booking for this client');
      }
      if (currentStatus(booking, this.clock.now()) !== 'pending_payment') {
        throw new InvalidBookingStateError('The booking is not waiting for payment');
      }
      return {
        payment: await new PaymentStore(store.executor).open(booking, commissionBps),
        holdExpiresAt: booking.holdExpiresAt,
      };
    });
    if (payment.status !== 'created') {
      throw new InvalidBookingStateError('The booking is already paid');
    }
    return paymentCheckoutSchema.parse({
      provider: 'razorpay',
      keyId,
      orderId: payment.providerOrderId ?? (await this.openOrder(payment, holdExpiresAt)),
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      payBefore: holdExpiresAt.toISOString(),
    });
  }

  /** Lets the page show the result at once. The payment is still looked up at Razorpay. */
  async verify(
    auth: AuthContext,
    bookingId: BookingId,
    { razorpayPaymentId, razorpaySignature }: VerifyPaymentRequest,
  ): Promise<ClientBooking> {
    const { keySecret } = this.requireConfig();
    await this.requireBooking(auth, bookingId);
    const payment = await this.reads().findForBooking(bookingId);
    const orderId = payment?.providerOrderId ?? null;
    if (
      payment === null ||
      orderId === null ||
      !isValidCheckoutSignature(
        { orderId, paymentId: razorpayPaymentId, signature: razorpaySignature },
        keySecret,
      )
    ) {
      throw new PaymentVerificationError();
    }
    await this.paymentSync.sync(payment.id);
    return this.clientBookings.get(auth, bookingId);
  }

  async getReceipt(auth: AuthContext, bookingId: BookingId): Promise<Receipt> {
    const booking = await this.requireBooking(auth, bookingId);
    const payment = await this.reads().findForBooking(bookingId);
    if (payment === null || payment.capturedAt === null) {
      throw new NotFoundError('The booking has not been paid');
    }
    const refund = await this.reads().findRefund(payment.id);
    const number = String(payment.receiptNumber).padStart(RECEIPT_NUMBER_DIGITS, '0');
    return receiptSchema.parse({
      receiptNumber: `${RECEIPT_NUMBER_PREFIX}${number}`,
      bookingId,
      issuedAt: payment.capturedAt.toISOString(),
      serviceTitle: booking.serviceTitle,
      practitionerName: booking.practitionerName,
      sessionStartsAt: booking.startsAt.toISOString(),
      amountMinor: payment.amountMinor,
      taxMinor: payment.taxMinor,
      refundMinor: refund?.amountMinor ?? 0,
      refundStatus: refund?.status ?? null,
      currency: payment.currency,
      paymentReference: payment.providerPaymentId,
    });
  }

  private async openOrder(payment: PaymentRecord, holdExpiresAt: Date): Promise<string> {
    const { id: paymentId, amountMinor, currency } = payment;
    const order = await this.provider.openOrder({ receipt: paymentId, amountMinor, currency });
    if (order.amountMinor !== amountMinor || order.currency !== currency) {
      throw new Error('The Razorpay order does not match our payment');
    }
    const isAttached = await this.bookings.inTransaction(async (store) => {
      const isNew = await new PaymentStore(store.executor).attachOrder(
        paymentId,
        order.id,
        this.clock.now(),
      );
      if (isNew) {
        const startAfter = new Date(holdExpiresAt.getTime() - FINAL_CHECK_BEFORE_HOLD_ENDS_MS);
        await this.jobs.enqueue(store.executor, paymentSyncJob, { paymentId }, { startAfter });
      }
      return isNew;
    });
    if (isAttached) {
      return order.id;
    }
    // Another request attached its order first. Only that one is tracked, so only it may be paid.
    const orderId = (await this.reads().find(paymentId))?.providerOrderId ?? null;
    if (orderId === null) {
      throw new Error('A payment lost its Razorpay order');
    }
    return orderId;
  }

  private async requireBooking(auth: AuthContext, bookingId: BookingId): Promise<BookingDetails> {
    const booking = await this.bookings.reads.find(ownBookings(auth), bookingId);
    if (booking === null) {
      throw new NotFoundError('No such booking for this client');
    }
    return booking;
  }

  private reads(): PaymentStore {
    return new PaymentStore(this.bookings.reads.executor);
  }

  private requireConfig(): PaymentsConfig {
    if (this.config.payments === null) {
      throw new ServiceUnavailableError('Payments are not configured');
    }
    return this.config.payments;
  }
}

function ownBookings(auth: AuthContext): BookingScope {
  return { kind: 'client', clientId: auth.userId };
}
