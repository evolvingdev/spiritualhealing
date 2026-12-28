import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  findReceivedPayment,
  isReturned,
  parsePaymentId,
  type PaymentId,
  type ProviderPayment,
} from '@spiritualhealing/domain';
import { z } from 'zod';
import { queueNotification, queueReminders } from '../bookings/booking-notification.job.js';
import { bookingRefundJob } from '../bookings/booking-refund.job.js';
import { BookingsRepository } from '../bookings/bookings.repository.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import type { JobDefinition } from '../infrastructure/jobs/job-definition.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
} from '../infrastructure/razorpay/payment-provider.js';
import { PaymentStore, type PaymentRecord } from './payment-store.js';
import { RefundsService } from './refunds.service.js';
import { SettlementService } from './settlement.service.js';

export const paymentSyncJob: JobDefinition<{ readonly paymentId: string }> = {
  name: 'payments.sync',
  payloadSchema: z.strictObject({ paymentId: z.uuid() }),
};

/**
 * Brings a payment into line with what Razorpay says now. Webhooks, the checkout result and the
 * daily check all end here: none of them is believed, they only say when to look. That makes
 * duplicate, late and out-of-order events harmless.
 */
@Injectable()
export class PaymentSyncService implements OnModuleInit {
  private readonly logger = new Logger(PaymentSyncService.name);

  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    @Inject(RefundsService) private readonly refunds: RefundsService,
    @Inject(SettlementService) private readonly settlement: SettlementService,
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.jobs.register(paymentSyncJob, async ({ paymentId }) => {
      const id = parsePaymentId(paymentId);
      if (id !== null) {
        await this.sync(id);
      }
    });
  }

  async sync(paymentId: PaymentId): Promise<void> {
    const payment = await new PaymentStore(this.bookings.reads.executor).find(paymentId);
    if (payment === null || payment.providerOrderId === null) {
      return;
    }
    if (payment.status === 'refund_pending') {
      await this.refunds.refundBooking(payment.bookingId);
      return;
    }
    if (payment.status === 'refunded') {
      return;
    }
    const attempts = await this.provider.listOrderPayments(payment.providerOrderId);
    const received = findReceivedPayment(attempts, {
      orderId: payment.providerOrderId,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
    });
    if (received !== null) {
      if (payment.status === 'created') {
        await this.recordReceived(payment, received);
      }
      if (isReturned(received)) {
        await this.refunds.recordOutsideRefund(payment.bookingId);
      }
    } else if (attempts.some(({ status }) => status === 'authorized')) {
      // Razorpay returns uncaptured money after a few days: automatic capture must be switched on.
      this.logger.warn(
        { event: 'payments.not_captured', paymentId },
        'A payment is authorised but not captured',
      );
    }
  }

  /**
   * The booking is confirmed while its slot is still held, unless the money has already gone back. Once the slot was released it may
   * belong to someone else, so the money goes back instead.
   */
  private async recordReceived(
    { id: paymentId, bookingId }: PaymentRecord,
    received: ProviderPayment,
  ): Promise<void> {
    await this.bookings.inTransaction(async (store) => {
      const payments = new PaymentStore(store.executor);
      const booking = await store.lock({ kind: 'everyone' }, bookingId);
      const payment = await payments.lockForBooking(bookingId);
      if (booking === null || payment?.status !== 'created') {
        return;
      }
      const now = this.clock.now();
      await payments.update(
        paymentId,
        { status: 'captured', providerPaymentId: received.id, capturedAt: now },
        now,
      );
      await payments.addLedgerEntry({
        kind: 'charge',
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        paymentId,
      });
      if (isReturned(received)) {
        return;
      }
      if (booking.status === 'pending_payment') {
        await store.update(bookingId, { status: 'confirmed', confirmedAt: now }, now);
        await this.settlement.schedule(store, bookingId, booking.endsAt);
        await queueNotification(this.jobs, store, booking, 'confirmed');
        await queueReminders(this.jobs, store, booking, now);
      } else {
        await this.jobs.enqueue(store.executor, bookingRefundJob, { bookingId });
      }
    });
  }
}
