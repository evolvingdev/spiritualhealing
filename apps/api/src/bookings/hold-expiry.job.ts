import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { currentStatus, parseBookingId } from '@spiritualhealing/domain';
import { z } from 'zod';
import { CLOCK, type Clock } from '../common/time/clock.js';
import type { JobDefinition } from '../infrastructure/jobs/job-definition.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import { BookingsRepository } from './bookings.repository.js';

/** Covers a small difference between the database's clock, which starts jobs, and ours. */
const EARLY_RUN_RETRY_MS = 5_000;

export const holdExpiryJob: JobDefinition<{ readonly bookingId: string }> = {
  name: 'bookings.expire-hold',
  payloadSchema: z.strictObject({ bookingId: z.uuid() }),
};

/** Marks an unpaid booking as expired once its hold runs out. Harmless if it was paid meanwhile. */
@Injectable()
export class HoldExpiryJob implements OnModuleInit {
  constructor(
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.jobs.register(holdExpiryJob, ({ bookingId }) => this.run(bookingId));
  }

  async run(bookingId: string): Promise<void> {
    const id = parseBookingId(bookingId);
    if (id === null) {
      throw new Error('The job payload is not a booking ID');
    }
    await this.bookings.inTransaction(async (store) => {
      const booking = await store.lock({ kind: 'everyone' }, id);
      if (booking?.status !== 'pending_payment') {
        return;
      }
      const now = this.clock.now();
      if (currentStatus(booking, now) === 'expired') {
        await store.update(id, { status: 'expired' }, now);
        return;
      }
      const startAfter = new Date(booking.holdExpiresAt.getTime() + EARLY_RUN_RETRY_MS);
      await this.jobs.enqueue(store.executor, holdExpiryJob, { bookingId }, { startAfter });
    });
  }
}
