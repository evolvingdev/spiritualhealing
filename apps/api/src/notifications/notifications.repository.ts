import { Inject, Injectable } from '@nestjs/common';
import { notificationDeliveries, type Database } from '@spiritualhealing/db';
import type { BookingId, UserId } from '@spiritualhealing/domain';
import { and, eq, sql } from 'drizzle-orm';
import type {
  NotificationKind,
  NotificationRecipient,
} from '../bookings/booking-notification.job.js';
import { DATABASE } from '../database/database.module.js';

export interface Delivery {
  readonly bookingId: BookingId;
  readonly kind: NotificationKind;
  readonly recipient: NotificationRecipient;
  readonly startsAt: Date;
}

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Through the SECURITY DEFINER function: the runtime role never reads `auth.users` itself. */
  async findEmail(userId: UserId): Promise<string | null> {
    const rows = await this.db.execute<{ email: string | null }>(
      sql`select app.get_user_email(${userId}::uuid) as email`,
    );
    return rows[0]?.email ?? null;
  }

  async wasSent({ bookingId, kind, recipient, startsAt }: Delivery): Promise<boolean> {
    const rows = await this.db
      .select({ id: notificationDeliveries.id })
      .from(notificationDeliveries)
      .where(
        and(
          eq(notificationDeliveries.bookingId, bookingId),
          eq(notificationDeliveries.kind, kind),
          eq(notificationDeliveries.recipient, recipient),
          eq(notificationDeliveries.startsAt, startsAt),
        ),
      );
    return rows.length > 0;
  }

  async recordSent(delivery: Delivery, sentAt: Date): Promise<void> {
    await this.db
      .insert(notificationDeliveries)
      .values({ ...delivery, sentAt })
      .onConflictDoNothing();
  }
}
