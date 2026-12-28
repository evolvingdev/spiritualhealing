import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { parseBookingId, refundOwed, type BookingId } from '@spiritualhealing/domain';
import { queueNotification } from '../bookings/booking-notification.job.js';
import { bookingRefundJob } from '../bookings/booking-refund.job.js';
import { BookingsRepository } from '../bookings/bookings.repository.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
  type ProviderRefund,
} from '../infrastructure/razorpay/payment-provider.js';
import { PaymentStore, type PaymentRecord, type RefundRecord } from './payment-store.js';

const PENDING_REFUND_CHECK_MS = 60 * 60 * 1000;

interface OpenRefund {
  readonly payment: PaymentRecord;
  readonly refund: RefundRecord;
  readonly providerPaymentId: string;
}

/** Returns money that is owed: after a cancellation, or when a payment came too late. */
@Injectable()
export class RefundsService implements OnModuleInit {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.jobs.register(bookingRefundJob, async ({ bookingId }) => {
      const id = parseBookingId(bookingId);
      if (id !== null) {
        await this.refundBooking(id);
      }
    });
  }

  /**
   * Safe to repeat at any point. The refund is recorded before Razorpay is asked, and its ID is
   * the idempotency key, so a crash in between can never refund twice or forget.
   */
  async refundBooking(bookingId: BookingId): Promise<void> {
    const open = await this.openRefund(bookingId);
    if (open === null) {
      return;
    }
    const { refund, providerPaymentId } = open;
    const result = await this.provider.refund({
      providerPaymentId,
      refundId: refund.id,
      amountMinor: refund.amountMinor,
    });
    await this.recordResult(open, result);
  }

  /**
   * Someone returned the whole payment in Razorpay's dashboard. Our records follow: the refund is
   * entered as done, and a booking that still stands is cancelled, so nobody is paid from money
   * the client already has back.
   */
  async recordOutsideRefund(bookingId: BookingId): Promise<void> {
    await this.bookings.inTransaction(async (store) => {
      const payments = new PaymentStore(store.executor);
      const booking = await store.lock({ kind: 'everyone' }, bookingId);
      const payment = await payments.lockForBooking(bookingId);
      if (booking === null || payment?.status !== 'captured') {
        return;
      }
      const now = this.clock.now();
      if (booking.status === 'confirmed') {
        await store.update(
          bookingId,
          {
            status: 'cancelled',
            cancelledAt: now,
            cancelledBy: 'admin',
            refundMinor: payment.amountMinor,
          },
          now,
        );
        await queueNotification(this.jobs, store, booking, 'cancelled');
      } else if (booking.status === 'completed') {
        this.logger.error(
          { event: 'payments.refunded_after_settlement', bookingId },
          'A payment was refunded after the practitioner was credited; an admin has to settle it',
        );
      }
      const refund = await payments.openRefund(payment, payment.amountMinor);
      await this.markProcessed(payments, payment, refund, null, now);
    });
  }

  private async markProcessed(
    payments: PaymentStore,
    payment: PaymentRecord,
    refund: RefundRecord,
    providerRefundId: string | null,
    now: Date,
  ): Promise<void> {
    await payments.updateRefund(
      refund.id,
      { status: 'processed', providerRefundId, processedAt: now },
      now,
    );
    await payments.update(payment.id, { status: 'refunded' }, now);
    await payments.addLedgerEntry({
      kind: 'refund',
      amountMinor: refund.amountMinor,
      currency: refund.currency,
      refundId: refund.id,
    });
  }

  private async openRefund(bookingId: BookingId): Promise<OpenRefund | null> {
    return this.bookings.inTransaction(async (store) => {
      const payments = new PaymentStore(store.executor);
      const booking = await store.lock({ kind: 'everyone' }, bookingId);
      const payment = await payments.lockForBooking(bookingId);
      if (booking === null || payment === null || payment.providerPaymentId === null) {
        return null;
      }
      const owedMinor = refundOwed(booking, payment.amountMinor);
      if (owedMinor === 0) {
        return null;
      }
      const refund = await payments.openRefund(payment, owedMinor);
      if (refund.status !== 'pending') {
        return null;
      }
      if (payment.status === 'captured') {
        await payments.update(payment.id, { status: 'refund_pending' }, this.clock.now());
      }
      return { payment, refund, providerPaymentId: payment.providerPaymentId };
    });
  }

  private async recordResult(
    { payment, refund }: OpenRefund,
    { id: providerRefundId, status }: ProviderRefund,
  ): Promise<void> {
    const now = this.clock.now();
    await this.bookings.inTransaction(async (store) => {
      const payments = new PaymentStore(store.executor);
      await payments.lockForBooking(payment.bookingId);
      const current = await payments.findRefund(payment.id);
      if (current?.status !== 'pending') {
        return;
      }
      switch (status) {
        case 'processed':
          await this.markProcessed(payments, payment, refund, providerRefundId, now);
          await queueNotification(this.jobs, store, { id: payment.bookingId }, 'refund_processed', {
            recipients: ['client'],
          });
          return;
        case 'failed':
          await payments.updateRefund(refund.id, { status: 'failed', providerRefundId }, now);
          this.logger.error(
            { event: 'payments.refund_failed', paymentId: payment.id, refundId: refund.id },
            'Razorpay could not refund a payment; an admin has to',
          );
          return;
        case 'pending':
          await payments.updateRefund(refund.id, { providerRefundId }, now);
          await this.jobs.enqueue(
            store.executor,
            bookingRefundJob,
            { bookingId: payment.bookingId },
            { startAfter: new Date(now.getTime() + PENDING_REFUND_CHECK_MS) },
          );
      }
    });
  }
}
