'use server';

import {
  adminBookingSchema,
  idempotencyKeySchema,
  payoutSchema,
  recordPayoutRequestSchema,
} from '@spiritualhealing/shared';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { queryApi } from '@/lib/api/api-client';
import { rupeesToPaise } from '@/lib/format/money';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { parseFields, readTextFields } from '@/lib/forms/form-data';
import { toSafeInternalPath } from '@/lib/security/safe-redirect';

/** Always gives the client a full refund, whatever the time. */
export async function cancelAnyBooking(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const fields = readTextFields(formData);
  const bookingId = z.uuid().safeParse(fields.bookingId);
  if (!bookingId.success) {
    return actionError('internal_error');
  }
  const result = await queryApi({
    method: 'POST',
    path: `/admin/bookings/${bookingId.data}/cancel`,
    responseSchema: adminBookingSchema,
  });
  if (!result.ok && result.code !== 'invalid_booking_state') {
    return actionError(errorKeyForApiFailure(result));
  }
  // Back to the same list, whose card shows the booking as it now stands.
  const list = new URL(toSafeInternalPath(fields.returnTo), 'https://internal.invalid');
  return redirect({
    href: {
      pathname: list.pathname,
      query: {
        ...Object.fromEntries(list.searchParams),
        notice: result.ok ? 'cancelled' : 'changed',
      },
    },
    locale: await getLocale(),
  });
}

const payoutFormSchema = recordPayoutRequestSchema.extend({ idempotencyKey: idempotencyKeySchema });

/** Records a bank transfer that has already been made. Nothing is paid from here. */
export async function recordPayout(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const fields = readTextFields(formData);
  const parsed = parseFields(
    payoutFormSchema,
    {
      practitionerId: fields.practitionerId,
      idempotencyKey: fields.idempotencyKey,
      // Text that is not an amount becomes one the schema refuses, so it is reported.
      amountMinor: rupeesToPaise(fields.amount ?? '') ?? 0,
      bankReference: fields.bankReference,
    },
    { amountMinor: 'invalidAmount', bankReference: 'invalidBankReference' },
  );
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const { idempotencyKey, ...body } = parsed.data;
  const result = await queryApi({
    method: 'POST',
    path: '/admin/payouts',
    body,
    idempotencyKey,
    responseSchema: payoutSchema,
  });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  return redirect({
    href: { pathname: '/admin/payouts', query: { notice: 'recorded' } },
    locale: await getLocale(),
  });
}
