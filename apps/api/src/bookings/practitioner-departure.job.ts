import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { parseUserId, type UserId } from '@spiritualhealing/domain';
import { z } from 'zod';
import { InvalidBookingStateError } from '../common/errors/app-error.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import type { JobDefinition } from '../infrastructure/jobs/job-definition.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import { BookingCancellationService } from './booking-cancellation.service.js';
import { BookingsRepository } from './bookings.repository.js';

/** Queued in the transaction that revokes the role. */
export const practitionerDepartureJob: JobDefinition<{ readonly practitionerId: string }> = {
  name: 'bookings.cancel-for-practitioner',
  payloadSchema: z.strictObject({ practitionerId: z.uuid() }),
};

/**
 * Someone who is no longer a practitioner cannot hold their sessions, or even see them. Every
 * session still to come is cancelled as if by an admin, so each client is refunded in full.
 * Sessions already held are settled as usual.
 */
@Injectable()
export class PractitionerDepartureJob implements OnModuleInit {
  constructor(
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(BookingCancellationService) private readonly cancellation: BookingCancellationService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.jobs.register(practitionerDepartureJob, async ({ practitionerId }) => {
      const id = parseUserId(practitionerId);
      if (id !== null) {
        await this.run(id);
      }
    });
  }

  async run(practitionerId: UserId): Promise<void> {
    const orphaned = await this.bookings.reads.listWithoutPractitioner(
      practitionerId,
      this.clock.now(),
    );
    for (const bookingId of orphaned) {
      try {
        await this.cancellation.cancel({ kind: 'everyone' }, bookingId, 'admin');
      } catch (error) {
        // Cancelled, expired or completed by someone else in the meantime: nothing left to do.
        if (!(error instanceof InvalidBookingStateError)) {
          throw error;
        }
      }
    }
  }
}
