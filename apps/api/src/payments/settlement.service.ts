import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  isEarnedByPractitioner,
  parseBookingId,
  SETTLEMENT_DELAY_MS,
  splitPayment,
  type BookingId,
} from '@spiritualhealing/domain';
import { z } from 'zod';
import type { BookingStore } from '../bookings/booking-store.js';
import { BookingsRepository } from '../bookings/bookings.repository.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import type { JobDefinition } from '../infrastructure/jobs/job-definition.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import { PaymentStore } from './payment-store.js';

export const settlementJob: JobDefinition<{ readonly bookingId: string }> = {
  name: 'payments.settle-booking',
  payloadSchema: z.strictObject({ bookingId: z.uuid() }),
};

/**
 * A day after the session ends, completes the booking and credits the practitioner. Until then an
 * admin can still cancel it, which is how a no-show is refunded (ADR 0024).
 */
@Injectable()
export class SettlementService implements OnModuleInit {
  private readonly logger = new Logger(SettlementService.name);

  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.jobs.register(settlementJob, async ({ bookingId }) => {
      const id = parseBookingId(bookingId);
      if (id !== null) {
        await this.settle(id);
      }
    });
  }

  async schedule(store: BookingStore, bookingId: BookingId, endsAt: Date): Promise<void> {
    await this.jobs.enqueue(
      store.executor,
      settlementJob,
      { bookingId },
      { startAfter: settlesAt(endsAt) },
    );
  }

  async settle(bookingId: BookingId): Promise<void> {
    await this.bookings.inTransaction(async (store) => {
      const booking = await store.lock({ kind: 'everyone' }, bookingId);
      if (booking === null) {
        return;
      }
      const now = this.clock.now();
      if (now < settlesAt(booking.endsAt)) {
        // It was moved to a later time after this job was queued.
        await this.schedule(store, bookingId, booking.endsAt);
        return;
      }
      const payments = new PaymentStore(store.executor);
      const payment = await payments.lockForBooking(bookingId);
      if (payment === null || payment.status === 'created' || !isEarnedByPractitioner(booking)) {
        return;
      }
      if (booking.status === 'confirmed') {
        await store.update(bookingId, { status: 'completed' }, now);
      }
      if (booking.practitionerId === null) {
        // Only possible when an identity was deleted outside the API, which refuses it.
        this.logger.error(
          { event: 'payments.earning_without_practitioner', bookingId },
          'A session was settled for a practitioner whose account no longer exists',
        );
        return;
      }
      await payments.addLedgerEntry({
        kind: 'earning',
        amountMinor: splitPayment(payment.amountMinor, payment.commissionBps).earningMinor,
        currency: payment.currency,
        practitionerId: booking.practitionerId,
        bookingId,
      });
    });
  }
}

function settlesAt(endsAt: Date): Date {
  return new Date(endsAt.getTime() + SETTLEMENT_DELAY_MS);
}
