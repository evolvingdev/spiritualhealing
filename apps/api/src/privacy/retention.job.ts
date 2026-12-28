import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  bookings,
  notificationDeliveries,
  payments,
  paymentWebhookEvents,
  type Database,
} from '@spiritualhealing/db';
import { and, eq, isNotNull, isNull, lt, notExists, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { DATABASE } from '../database/database.module.js';
import type { JobDefinition } from '../infrastructure/jobs/job-definition.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';

export const retentionJob: JobDefinition<Record<string, never>> = {
  name: 'privacy.retention',
  payloadSchema: z.strictObject({}),
};

const EVERY_NIGHT_AT_HALF_PAST_THREE = '30 3 * * *';
const DAY_MS = 24 * 60 * 60 * 1000;
const UNPAID_BOOKING_DAYS = 30;
const DELIVERY_RECORD_DAYS = 90;

/** Applies docs/retention.md: removes personal data once its purpose has ended. */
@Injectable()
export class RetentionJob implements OnModuleInit {
  private readonly logger = new Logger(RetentionJob.name);

  constructor(
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.jobs.registerScheduled(retentionJob, EVERY_NIGHT_AT_HALF_PAST_THREE, () => this.run());
  }

  async run(): Promise<void> {
    const unpaidBookings = await this.detachUnpaidBookings();
    const webhookEvents = await this.db
      .delete(paymentWebhookEvents)
      .where(lt(paymentWebhookEvents.receivedAt, this.daysAgo(DELIVERY_RECORD_DAYS)));
    const deliveries = await this.db
      .delete(notificationDeliveries)
      .where(lt(notificationDeliveries.sentAt, this.daysAgo(DELIVERY_RECORD_DAYS)));
    this.logger.log(
      {
        event: 'privacy.retention_applied',
        unpaidBookings,
        webhookEvents: webhookEvents.count,
        deliveries: deliveries.count,
      },
      'Removed personal data whose purpose has ended',
    );
  }

  /** Who nearly booked whom is nobody's business a month later. Bookings with a payment are kept. */
  private async detachUnpaidBookings(): Promise<number> {
    const receivedPayment = this.db
      .select({ one: sql`1` })
      .from(payments)
      .where(and(eq(payments.bookingId, bookings.id), isNotNull(payments.capturedAt)));
    const detached = await this.db
      .update(bookings)
      .set({ clientId: null })
      .where(
        and(
          isNotNull(bookings.clientId),
          isNull(bookings.confirmedAt),
          lt(bookings.createdAt, this.daysAgo(UNPAID_BOOKING_DAYS)),
          notExists(receivedPayment),
        ),
      );
    return detached.count;
  }

  private daysAgo(days: number): Date {
    return new Date(this.clock.now().getTime() - days * DAY_MS);
  }
}
