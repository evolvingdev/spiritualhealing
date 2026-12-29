import {
  earningsResponseSchema,
  receiptSchema,
  type EarningsResponse,
  type Receipt,
} from '@spiritualhealing/shared';
import { requireId } from '@/features/bookings/booking-queries';
import { queryApi } from '@/lib/api/api-client';
import { unwrap } from '@/lib/api/unwrap';

/** Null when the booking was never paid for. */
export async function findReceipt(bookingId: string): Promise<Receipt | null> {
  const result = await queryApi({
    method: 'GET',
    path: `/bookings/${requireId(bookingId)}/receipt`,
    responseSchema: receiptSchema,
  });
  return !result.ok && result.code === 'not_found' ? null : unwrap(result);
}

export async function getEarnings(cursor: string | undefined): Promise<EarningsResponse> {
  const query = new URLSearchParams(cursor === undefined ? {} : { cursor });
  return unwrap(
    await queryApi({
      method: 'GET',
      path: `/practitioner/earnings?${query.toString()}`,
      responseSchema: earningsResponseSchema,
    }),
  );
}
