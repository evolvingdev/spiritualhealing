import {
  clientBookingListSchema,
  clientBookingSchema,
  practitionerBookingListSchema,
  practitionerBookingSchema,
  type ClientBooking,
  type ClientBookingList,
  type PractitionerBooking,
  type PractitionerBookingList,
} from '@spiritualhealing/shared';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { queryApi } from '@/lib/api/api-client';
import { unwrap } from '@/lib/api/unwrap';
import { firstValue, type SearchParams } from '@/lib/search-params';

export interface BookingListRequest {
  readonly period: 'upcoming' | 'past';
  readonly cursor?: string | undefined;
  readonly limit?: number;
}

export async function readBookingListRequest(
  searchParams: SearchParams,
): Promise<BookingListRequest> {
  const query = await searchParams;
  return {
    period: firstValue(query.period) === 'past' ? 'past' : 'upcoming',
    cursor: firstValue(query.cursor),
  };
}

function queryOf({ period, cursor, limit }: BookingListRequest): string {
  return new URLSearchParams({
    period,
    ...(cursor === undefined ? {} : { cursor }),
    ...(limit === undefined ? {} : { limit: String(limit) }),
  }).toString();
}

/** IDs come from the address bar; anything else is a page that does not exist. */
export function requireId(id: string): string {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) {
    notFound();
  }
  return parsed.data;
}

export async function listOwnBookings(request: BookingListRequest): Promise<ClientBookingList> {
  return unwrap(
    await queryApi({
      method: 'GET',
      path: `/bookings?${queryOf(request)}`,
      responseSchema: clientBookingListSchema,
    }),
  );
}

export const getOwnBooking = cache(async (bookingId: string): Promise<ClientBooking> =>
  unwrap(
    await queryApi({
      method: 'GET',
      path: `/bookings/${requireId(bookingId)}`,
      responseSchema: clientBookingSchema,
    }),
  ),
);

export async function listPracticeBookings(
  request: BookingListRequest,
): Promise<PractitionerBookingList> {
  return unwrap(
    await queryApi({
      method: 'GET',
      path: `/practitioner/bookings?${queryOf(request)}`,
      responseSchema: practitionerBookingListSchema,
    }),
  );
}

export const getPracticeBooking = cache(async (bookingId: string): Promise<PractitionerBooking> =>
  unwrap(
    await queryApi({
      method: 'GET',
      path: `/practitioner/bookings/${requireId(bookingId)}`,
      responseSchema: practitionerBookingSchema,
    }),
  ),
);
