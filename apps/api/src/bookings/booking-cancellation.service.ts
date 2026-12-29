import { Inject, Injectable } from '@nestjs/common';
import {
  canCancel,
  refundOnCancellation,
  type BookingId,
  type BookingParty,
} from '@spiritualhealing/domain';
import type { CancelBookingRequest } from '@spiritualhealing/shared';
import {
  BookingChangedError,
  InvalidBookingStateError,
  NotFoundError,
} from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import { queueNotification } from './booking-notification.job.js';
import { bookingRefundJob } from './booking-refund.job.js';
import type { BookingRecord, BookingScope, BookingStore } from './booking-store.js';
import { BookingsRepository } from './bookings.repository.js';

export interface CancellationOptions {
  /** What the person cancelling was told. Without it, nothing is compared. */
  readonly expected?: CancelBookingRequest;
  readonly onCancelled?: (store: BookingStore, booking: BookingRecord) => Promise<void>;
}

/** Cancelling is the same for everyone; only the scope, and who bears the loss, differ. */
@Injectable()
export class BookingCancellationService {
  constructor(
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Repeating a cancellation changes nothing. `expected` is compared under the lock, so a payment
   * that arrives at the same moment cannot slip in between. `onCancelled` runs in the same
   * transaction, only when the booking was actually cancelled by this call.
   */
  async cancel(
    scope: BookingScope,
    bookingId: BookingId,
    by: BookingParty,
    { expected, onCancelled }: CancellationOptions = {},
  ): Promise<void> {
    await this.bookings.inTransaction(async (store) => {
      const booking = await store.lock(scope, bookingId);
      if (booking === null) {
        throw new NotFoundError('No such booking for this caller');
      }
      if (booking.status === 'cancelled' && booking.cancelledBy === by) {
        return;
      }
      const now = this.clock.now();
      if (!canCancel(booking, by, now)) {
        throw new InvalidBookingStateError(`A ${by} cannot cancel this ${booking.status} booking`);
      }
      const refundMinor = refundOnCancellation(booking, by, now);
      if (
        expected !== undefined &&
        (expected.expectedStatus !== booking.status || expected.expectedRefundMinor !== refundMinor)
      ) {
        throw new BookingChangedError(
          `Told ${expected.expectedStatus}, but the booking is ${booking.status}, or the refund differs`,
        );
      }
      const cancelled = await store.update(
        bookingId,
        {
          status: 'cancelled',
          cancelledAt: now,
          cancelledBy: by,
          refundMinor,
        },
        now,
      );
      if (refundMinor > 0) {
        await this.jobs.enqueue(store.executor, bookingRefundJob, { bookingId });
      }
      // Nobody was told about a booking that was never paid.
      if (booking.confirmedAt !== null) {
        await queueNotification(this.jobs, store, booking, 'cancelled');
      }
      await onCancelled?.(store, cancelled);
    });
  }
}
