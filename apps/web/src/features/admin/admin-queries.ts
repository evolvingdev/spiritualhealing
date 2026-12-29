import {
  adminBookingListSchema,
  payoutsDueResponseSchema,
  type AdminBookingList,
  type PayoutsDueResponse,
} from '@spiritualhealing/shared';
import { queryApi } from '@/lib/api/api-client';
import { unwrap } from '@/lib/api/unwrap';

export interface AdminBookingFilter {
  readonly period: 'upcoming' | 'past';
  readonly cursor?: string | undefined;
  readonly clientId?: string | undefined;
  readonly practitionerId?: string | undefined;
}

function toQuery(values: Readonly<Record<string, string | undefined>>): string {
  return new URLSearchParams(
    Object.entries(values).flatMap(([name, value]) => (value === undefined ? [] : [[name, value]])),
  ).toString();
}

export async function listAllBookings(filter: AdminBookingFilter): Promise<AdminBookingList> {
  return unwrap(
    await queryApi({
      method: 'GET',
      path: `/admin/bookings?${toQuery({ ...filter })}`,
      responseSchema: adminBookingListSchema,
    }),
  );
}

export async function listPayoutsDue(cursor: string | undefined): Promise<PayoutsDueResponse> {
  return unwrap(
    await queryApi({
      method: 'GET',
      path: `/admin/payouts/due?${toQuery({ cursor })}`,
      responseSchema: payoutsDueResponseSchema,
    }),
  );
}
