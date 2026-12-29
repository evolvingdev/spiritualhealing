'use server';

import {
  clientBookingSchema,
  createBookingRequestSchema,
  idempotencyKeySchema,
  practitionerBookingSchema,
  rescheduleBookingRequestSchema,
} from '@spiritualhealing/shared';
import { refresh } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { getPathname, redirect } from '@/i18n/navigation';
import { queryApi, type ApiResult } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { readTextFields } from '@/lib/forms/form-data';
import { toSafeInternalPath } from '@/lib/security/safe-redirect';
import { isRefundable } from './refundable';

const newBookingSchema = createBookingRequestSchema.extend({
  idempotencyKey: idempotencyKeySchema,
  /** The page the time was chosen on: returned to for fresh times, or after adding a name. */
  chooserPath: z.string().max(512),
});

/** Holds the chosen time. The key was made with the form, so pressing twice books once. */
export async function createBooking(
  _previous: ActionState<'held'>,
  formData: FormData,
): Promise<ActionState<'held'>> {
  const parsed = newBookingSchema.safeParse(readTextFields(formData));
  if (!parsed.success) {
    return actionError('internal_error');
  }
  const { idempotencyKey, chooserPath: untrustedPath, ...body } = parsed.data;
  const chooserPath = toSafeInternalPath(untrustedPath);
  const locale = await getLocale();
  const result = await queryApi({
    method: 'POST',
    path: '/bookings',
    body,
    idempotencyKey,
    responseSchema: clientBookingSchema,
  });
  if (result.ok) {
    // The form opens it with a full page load, which the payment page needs for its own policy.
    const payUrl = getPathname({ href: `/bookings/${result.data.id}/pay`, locale });
    return { status: 'success', message: 'held', values: { payUrl } };
  }
  switch (result.code) {
    case 'profile_incomplete': {
      const back = `${chooserPath}?${new URLSearchParams({ start: body.startsAt }).toString()}`;
      return redirect({ href: { pathname: '/account/profile', query: { next: back } }, locale });
    }
    case 'slot_unavailable':
      return redirect({ href: { pathname: chooserPath, query: { notice: 'taken' } }, locale });
    case 'limit_reached':
      return actionError('too_many_holds');
    case 'validation_error':
      // The form sends only what the page offered, so what is left is booking one's own service.
      return actionError('own_service');
    default:
      return actionError(errorKeyForApiFailure(result));
  }
}

const moveSchema = rescheduleBookingRequestSchema.extend({ bookingId: z.uuid() });

export async function rescheduleBooking(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const parsed = moveSchema.safeParse(readTextFields(formData));
  if (!parsed.success) {
    return actionError('internal_error');
  }
  const { bookingId, ...body } = parsed.data;
  const locale = await getLocale();
  const result = await queryApi({
    method: 'POST',
    path: `/bookings/${bookingId}/reschedule`,
    body,
    responseSchema: clientBookingSchema,
  });
  if (result.ok) {
    return redirect({
      href: { pathname: `/bookings/${bookingId}`, query: { notice: 'moved' } },
      locale,
    });
  }
  return result.code === 'slot_unavailable'
    ? redirect({
        href: { pathname: `/bookings/${bookingId}/reschedule`, query: { notice: 'taken' } },
        locale,
      })
    : actionError(errorKeyForApiFailure(result));
}

const cancelSchema = z.object({
  bookingId: z.uuid(),
  /** What the dialog promised. The API decides; this makes sure the promise still holds. */
  promisedRefund: z.enum(['full', 'none']),
});

export async function cancelOwnBooking(
  _previous: ActionState<'cancelled'>,
  formData: FormData,
): Promise<ActionState<'cancelled'>> {
  const parsed = cancelSchema.safeParse(readTextFields(formData));
  if (!parsed.success) {
    return actionError('internal_error');
  }
  const { bookingId, promisedRefund } = parsed.data;
  const path = `/bookings/${bookingId}`;
  if (promisedRefund === 'full') {
    // The page may have been open since before the deadline. Never cancel on a stale promise.
    const current = await queryApi({ method: 'GET', path, responseSchema: clientBookingSchema });
    if (!current.ok) {
      return actionError(errorKeyForApiFailure(current));
    }
    if (!isRefundable(current.data)) {
      refresh();
      return actionError('refund_changed');
    }
  }
  return finishCancellation(
    await queryApi({
      method: 'POST',
      path: `${path}/cancel`,
      responseSchema: clientBookingSchema,
    }),
  );
}

export async function cancelPracticeBooking(
  _previous: ActionState<'cancelled'>,
  formData: FormData,
): Promise<ActionState<'cancelled'>> {
  const bookingId = z.uuid().safeParse(readTextFields(formData).bookingId);
  if (!bookingId.success) {
    return actionError('internal_error');
  }
  return finishCancellation(
    await queryApi({
      method: 'POST',
      path: `/practitioner/bookings/${bookingId.data}/cancel`,
      responseSchema: practitionerBookingSchema,
    }),
  );
}

function finishCancellation(result: ApiResult<unknown>): ActionState<'cancelled'> {
  // Whatever the answer, the page should show the booking as it now stands.
  refresh();
  return result.ok
    ? { status: 'success', message: 'cancelled' }
    : actionError(errorKeyForApiFailure(result));
}
