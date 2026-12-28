import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { isReminderDue, parseBookingId, type BookingId } from '@spiritualhealing/domain';
import { ProfilesRepository } from '../accounts/profiles.repository.js';
import {
  bookingNotificationJob,
  type NotificationKind,
  type NotificationRecipient,
} from '../bookings/booking-notification.job.js';
import type { BookingDetails } from '../bookings/booking-store.js';
import { BookingsRepository } from '../bookings/bookings.repository.js';
import { CLOCK, type Clock } from '../common/time/clock.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import { EMAIL_SENDER, type EmailSender } from '../infrastructure/email/email-sender.js';
import { JobQueue } from '../infrastructure/jobs/job-queue.js';
import { writeNotification } from './notification-text.js';
import { NotificationsRepository } from './notifications.repository.js';

const DEFAULT_LOCALE = 'en-IN';
const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

/** Emails about bookings. Looks everything up when the job runs, so old news is never sent. */
@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(JobQueue) private readonly jobs: JobQueue,
    @Inject(BookingsRepository) private readonly bookings: BookingsRepository,
    @Inject(NotificationsRepository) private readonly notifications: NotificationsRepository,
    @Inject(ProfilesRepository) private readonly profiles: ProfilesRepository,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onModuleInit(): void {
    this.jobs.register(bookingNotificationJob, async ({ bookingId, kind, recipient }) => {
      const id = parseBookingId(bookingId);
      if (id !== null) {
        await this.notify(id, kind, recipient);
      }
    });
  }

  /**
   * Sent at least once: the record is written after the provider accepted the email, so only a
   * crash in between can repeat one, and none is ever lost.
   */
  async notify(
    bookingId: BookingId,
    kind: NotificationKind,
    recipient: NotificationRecipient,
  ): Promise<void> {
    const { email: emailConfig } = this.config;
    if (!this.email.isEnabled || emailConfig === null) {
      return;
    }
    const booking = await this.bookings.reads.find({ kind: 'everyone' }, bookingId);
    const userId = recipient === 'client' ? booking?.clientId : booking?.practitionerId;
    if (booking === null || userId === null || userId === undefined) {
      return;
    }
    const delivery = { bookingId, kind, recipient, startsAt: booking.startsAt };
    if (!isStillTrue(booking, kind, this.clock.now())) {
      return;
    }
    if (await this.notifications.wasSent(delivery)) {
      return;
    }
    const [to, profile] = await Promise.all([
      this.notifications.findEmail(userId),
      this.profiles.find(userId),
    ]);
    if (to === null) {
      return;
    }
    const { subject, text } = writeNotification({
      kind,
      recipient,
      startsAt: booking.startsAt,
      refundMinor: booking.refundMinor ?? 0,
      locale: profile?.locale ?? DEFAULT_LOCALE,
      timeZone: profile?.timeZone ?? DEFAULT_TIME_ZONE,
      webBaseUrl: emailConfig.webBaseUrl,
    });
    await this.email.send({ to, subject, text });
    await this.notifications.recordSent(delivery, this.clock.now());
  }
}

/** The booking may have been cancelled, moved or refunded since the job was queued. */
function isStillTrue(booking: BookingDetails, kind: NotificationKind, now: Date): boolean {
  switch (kind) {
    case 'confirmed':
    case 'rescheduled':
      return booking.status === 'confirmed';
    case 'cancelled':
      return booking.status === 'cancelled';
    case 'refund_processed':
      return (booking.refundMinor ?? 0) > 0;
    case 'reminder_day_before':
    case 'reminder_hour_before':
      return booking.status === 'confirmed' && isReminderDue(booking.startsAt, kind, now);
  }
}
