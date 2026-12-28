import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { bookingRefundJob } from '../bookings/booking-refund.job.js';
import { BookingsRepository } from '../bookings/bookings.repository.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import type { JobDefinition } from '../infrastructure/jobs/job-definition.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import { PaymentStore } from './payment-store.js';
import { paymentSyncJob } from './payment-sync.service.js';

export const reconciliationJob: JobDefinition<Record<string, never>> = {
  name: 'payments.reconcile',
  payloadSchema: z.strictObject({}),
};

const EVERY_NIGHT_AT_THREE = '0 3 * * *';
const LOOK_BACK_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_PER_RUN = 500;

/** Catches what webhooks and retries missed: looks again at every payment left unfinished. */
@Injectable()
export class ReconciliationJob implements OnModuleInit {
  private readonly logger = new Logger(ReconciliationJob.name);

  constructor(
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.jobs.registerScheduled(reconciliationJob, EVERY_NIGHT_AT_THREE, () => this.run());
  }

  async run(): Promise<void> {
    const { executor } = this.bookings.reads;
    const payments = new PaymentStore(executor);
    const since = new Date(this.clock.now().getTime() - LOOK_BACK_MS);
    const unpaid = await payments.listUnpaid(since, MAX_PER_RUN);
    const awaitingRefund = await payments.listAwaitingRefund(MAX_PER_RUN);
    for (const { id } of unpaid) {
      await this.jobs.enqueue(executor, paymentSyncJob, { paymentId: id });
    }
    for (const { bookingId } of awaitingRefund) {
      await this.jobs.enqueue(executor, bookingRefundJob, { bookingId });
    }
    this.logger.log(
      {
        event: 'payments.reconciliation_queued',
        unpaid: unpaid.length,
        awaitingRefund: awaitingRefund.length,
      },
      'Queued unfinished payments for another look',
    );
  }
}
