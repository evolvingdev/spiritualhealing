'use server';

import {
  cancelBookingRequestSchema,
  clientBookingSchema,
  createBookingRequestSchema,
  idempotencyKeySchema,
  practitionerBookingSchema,
  rescheduleBookingRequestSchema,
} from '@spiritualhealing/shared';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { getPathname, redirect } from '@/i18n/navigation';
import { queryApi, type ApiResult } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { readTextFields } from '@/lib/forms/form-data';
import { forgetVisitedPages } from '@/lib/forget-visited-pages';
import { toSafeInternalPath } from '@/lib/security/safe-redirect';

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

/** What the dialog said, in the API's own terms. The API cancels only if it is still true. */
const cancelSchema = cancelBookingRequestSchema.extend({
  bookingId: z.uuid(),
  expectedRefundMinor: z.coerce.number().pipe(cancelBookingRequestSchema.shape.expectedRefundMinor),
});

export async function cancelOwnBooking(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const parsed = cancelSchema.safeParse(readTextFields(formData));
  if (!parsed.success) {
    return actionError('internal_error');
  }
  const { bookingId, ...body } = parsed.data;
  return showOutcome(
    await queryApi({
      method: 'POST',
      path: `/bookings/${bookingId}/cancel`,
      body,
      responseSchema: clientBookingSchema,
    }),
    `/bookings/${bookingId}`,
  );
}

export async function cancelPracticeBooking(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const bookingId = z.uuid().safeParse(readTextFields(formData).bookingId);
  if (!bookingId.success) {
    return actionError('internal_error');
  }
  return showOutcome(
    await queryApi({
      method: 'POST',
      path: `/practitioner/bookings/${bookingId.data}/cancel`,
      responseSchema: practitionerBookingSchema,
    }),
    `/practice/bookings/${bookingId.data}`,
  );
}

/** The booking's page says what happened. The dialog, and its button, may be gone by then. */
async function showOutcome(
  result: ApiResult<unknown>,
  pathname: string,
): Promise<ActionState<never>> {
  const hasChanged =
    !result.ok && (result.code === 'booking_changed' || result.code === 'invalid_booking_state');
  if (!result.ok && !hasChanged) {
    return actionError(errorKeyForApiFailure(result));
  }
  forgetVisitedPages();
  return redirect({
    href: { pathname, query: { notice: hasChanged ? 'changed' : 'cancelled' } },
    locale: await getLocale(),
  });
}
