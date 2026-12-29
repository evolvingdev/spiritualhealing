import {
  canCancel,
  canReschedule,
  currentStatus,
  freeCancellationUntil,
} from '@spiritualhealing/domain';
import type { AdminBooking, ClientBooking, PractitionerBooking } from '@spiritualhealing/shared';
import { decodeCursor, encodeCursor } from '../common/http/instant-cursor.js';
import type { BookingDetails, BookingPage } from './booking-store.js';

/**
 * What each party sees of a booking. Fields are listed one by one, and the services pass the
 * result through a strict schema, so nothing leaves by accident.
 */
export function toClientBooking(booking: BookingDetails, now: Date): ClientBooking {
  const status = currentStatus(booking, now);
  const { practitionerSlug: slug, practitionerName: displayName } = booking;
  return {
    ...commonFields(booking, now),
    serviceId: booking.serviceId,
    practitioner: slug === null || displayName === null ? null : { slug, displayName },
    holdExpiresAt: status === 'pending_payment' ? booking.holdExpiresAt.toISOString() : null,
    freeCancellationUntil: freeCancellationUntil(booking).toISOString(),
    canCancel: canCancel(booking, 'client', now),
    canReschedule: canReschedule(booking, now),
    meetingUrl: status === 'confirmed' ? booking.meetingUrl : null,
  };
}

export function toPractitionerBooking(booking: BookingDetails, now: Date): PractitionerBooking {
  return {
    ...commonFields(booking, now),
    client: booking.clientName === null ? null : { displayName: booking.clientName },
    canCancel: canCancel(booking, 'practitioner', now),
  };
}

export function toAdminBooking(booking: BookingDetails, now: Date): AdminBooking {
  return {
    ...commonFields(booking, now),
    clientId: booking.clientId,
    practitionerId: booking.practitionerId,
    canCancel: canCancel(booking, 'admin', now),
  };
}

export interface BookingPageQuery {
  readonly period: 'upcoming' | 'past';
  readonly cursor?: string | undefined;
  readonly limit: number;
}

/** Asks for one more than the page size, which shows whether there is another page. */
export function toBookingPage({ period, cursor, limit }: BookingPageQuery): BookingPage {
  return {
    period,
    after: cursor === undefined ? null : decodeCursor(cursor),
    limit: limit + 1,
  };
}

export function toPageResponse<View>(
  found: readonly BookingDetails[],
  limit: number,
  toView: (booking: BookingDetails) => View,
): { items: View[]; nextCursor: string | null } {
  const items = found.slice(0, limit);
  const last = items.at(-1);
  return {
    items: items.map(toView),
    nextCursor:
      found.length > limit && last !== undefined
        ? encodeCursor({ at: last.startsAt, id: last.id })
        : null,
  };
}

function commonFields(booking: BookingDetails, now: Date) {
  return {
    id: booking.id,
    status: currentStatus(booking, now),
    serviceTitle: booking.serviceTitle,
    startsAt: booking.startsAt.toISOString(),
    endsAt: booking.endsAt.toISOString(),
    priceMinor: booking.priceMinor,
    currency: 'INR' as const,
    cancelledBy: booking.cancelledBy,
    refundMinor: booking.refundMinor,
  };
}
