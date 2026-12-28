import { Inject, Injectable } from '@nestjs/common';
import {
  bookings,
  consentEvents,
  journalEntries,
  moodCheckins,
  payments,
  policyAcceptances,
  practiceLogs,
  practices,
  practitionerProfiles,
  practitionerServices,
  practitionerWeeklyHours,
  refunds,
  sessionIntakes,
  userProfiles,
  type Database,
} from '@spiritualhealing/db';
import type { UserId } from '@spiritualhealing/domain';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { recordAuditEvent, type AuditEvent } from '../audit/audit-log.js';
import { DATABASE } from '../database/database.module.js';

/** Reads everything we hold about one person. Every query names that person, and is paged. */
@Injectable()
export class DataExportRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async readAccount(userId: UserId) {
    const [email, profiles, policies, consents] = await Promise.all([
      this.db.execute<{ email: string | null }>(
        sql`select app.get_user_email(${userId}::uuid) as email`,
      ),
      this.db
        .select({
          displayName: userProfiles.displayName,
          timeZone: userProfiles.timeZone,
          locale: userProfiles.locale,
        })
        .from(userProfiles)
        .where(eq(userProfiles.userId, userId)),
      this.db
        .select({
          policy: policyAcceptances.policy,
          version: policyAcceptances.version,
          acceptedAt: policyAcceptances.acceptedAt,
        })
        .from(policyAcceptances)
        .where(eq(policyAcceptances.userId, userId))
        .orderBy(asc(policyAcceptances.acceptedAt)),
      this.db
        .select({
          purpose: consentEvents.purpose,
          action: consentEvents.action,
          version: consentEvents.version,
          occurredAt: consentEvents.occurredAt,
        })
        .from(consentEvents)
        .where(eq(consentEvents.userId, userId))
        .orderBy(asc(consentEvents.id)),
    ]);
    return { email: email[0]?.email ?? null, profile: profiles[0] ?? null, policies, consents };
  }

  async readPractitioner(userId: UserId) {
    const [profiles, services, weeklyHours] = await Promise.all([
      this.db
        .select({
          slug: practitionerProfiles.slug,
          displayName: practitionerProfiles.displayName,
          headline: practitionerProfiles.headline,
          bio: practitionerProfiles.bio,
          languages: practitionerProfiles.languages,
          specialities: practitionerProfiles.specialities,
          timeZone: practitionerProfiles.timeZone,
          meetingUrl: practitionerProfiles.meetingUrl,
          status: practitionerProfiles.status,
        })
        .from(practitionerProfiles)
        .where(eq(practitionerProfiles.userId, userId)),
      this.db
        .select({
          title: practitionerServices.title,
          description: practitionerServices.description,
          durationMinutes: practitionerServices.durationMinutes,
          priceMinor: practitionerServices.priceMinor,
          currency: practitionerServices.currency,
          isActive: practitionerServices.isActive,
        })
        .from(practitionerServices)
        .where(eq(practitionerServices.practitionerId, userId)),
      this.db
        .select({
          weekday: practitionerWeeklyHours.weekday,
          startMinute: practitionerWeeklyHours.startMinute,
          endMinute: practitionerWeeklyHours.endMinute,
        })
        .from(practitionerWeeklyHours)
        .where(eq(practitionerWeeklyHours.practitionerId, userId)),
    ]);
    return profiles[0] === undefined ? null : { profile: profiles[0], services, weeklyHours };
  }

  async listBookings(clientId: UserId, limit: number, afterId: string | null) {
    return this.db
      .select({
        id: bookings.id,
        status: bookings.status,
        serviceTitle: bookings.serviceTitle,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        priceMinor: bookings.priceMinor,
        currency: bookings.currency,
        bookedAt: bookings.createdAt,
        cancelledAt: bookings.cancelledAt,
        paymentReference: payments.providerPaymentId,
        paidAt: payments.capturedAt,
        refundMinor: refunds.amountMinor,
        refundedAt: refunds.processedAt,
      })
      .from(bookings)
      .leftJoin(payments, eq(payments.bookingId, bookings.id))
      .leftJoin(refunds, eq(refunds.paymentId, payments.id))
      .where(
        and(
          eq(bookings.clientId, clientId),
          afterId === null ? undefined : gt(bookings.id, afterId),
        ),
      )
      .orderBy(asc(bookings.id))
      .limit(limit);
  }

  async listIntakes(clientId: UserId, limit: number, afterId: string | null) {
    return this.db
      .select({
        id: sessionIntakes.bookingId,
        content: sessionIntakes.content,
        updatedAt: sessionIntakes.updatedAt,
      })
      .from(sessionIntakes)
      .where(
        and(
          eq(sessionIntakes.clientId, clientId),
          afterId === null ? undefined : gt(sessionIntakes.bookingId, afterId),
        ),
      )
      .orderBy(asc(sessionIntakes.bookingId))
      .limit(limit);
  }

  async listMood(userId: UserId, limit: number, afterDate: string | null) {
    return this.db
      .select({ date: moodCheckins.entryDate, content: moodCheckins.content })
      .from(moodCheckins)
      .where(
        and(
          eq(moodCheckins.userId, userId),
          afterDate === null ? undefined : gt(moodCheckins.entryDate, afterDate),
        ),
      )
      .orderBy(asc(moodCheckins.entryDate))
      .limit(limit);
  }

  async listPractices(userId: UserId, limit: number, afterId: string | null) {
    return this.db
      .select({ id: practices.id, content: practices.content, isActive: practices.isActive })
      .from(practices)
      .where(
        and(eq(practices.userId, userId), afterId === null ? undefined : gt(practices.id, afterId)),
      )
      .orderBy(asc(practices.id))
      .limit(limit);
  }

  async listPracticeLogs(userId: UserId, limit: number, afterId: string | null) {
    return this.db
      .select({
        id: practiceLogs.id,
        practiceId: practiceLogs.practiceId,
        date: practiceLogs.entryDate,
        durationMinutes: practiceLogs.durationMinutes,
        content: practiceLogs.content,
      })
      .from(practiceLogs)
      .where(
        and(
          eq(practiceLogs.userId, userId),
          afterId === null ? undefined : gt(practiceLogs.id, afterId),
        ),
      )
      .orderBy(asc(practiceLogs.id))
      .limit(limit);
  }

  async listJournal(userId: UserId, limit: number, afterId: string | null) {
    return this.db
      .select({
        id: journalEntries.id,
        date: journalEntries.entryDate,
        content: journalEntries.content,
      })
      .from(journalEntries)
      .where(
        and(
          eq(journalEntries.userId, userId),
          afterId === null ? undefined : gt(journalEntries.id, afterId),
        ),
      )
      .orderBy(asc(journalEntries.id))
      .limit(limit);
  }

  async recordExport(audit: AuditEvent): Promise<void> {
    await recordAuditEvent(this.db, audit);
  }
}
