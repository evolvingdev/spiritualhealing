'use server';

import {
  saveIntakeRequestSchema,
  saveNotesRequestSchema,
  sessionRecordSchema,
} from '@spiritualhealing/shared';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { queryApi } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { parseFields, readTextFields } from '@/lib/forms/form-data';
import { forgetVisitedPages } from '@/lib/forget-visited-pages';

const bookingIdSchema = z.uuid();

/**
 * Saves, then goes back to the booking. The text is never sent back, and leaving means that the
 * browser's Back button fetches it anew: an old copy could otherwise be saved over the new one.
 * Staying and refreshing would open a practitioner's records, and be audited, once more.
 */
async function save(
  formData: FormData,
  schema: typeof saveIntakeRequestSchema,
  { apiPath, bookingPath, notice }: Readonly<Record<'apiPath' | 'bookingPath' | 'notice', string>>,
): Promise<ActionState<never>> {
  const { bookingId, content } = readTextFields(formData);
  const id = bookingIdSchema.safeParse(bookingId);
  if (!id.success) {
    return actionError('internal_error');
  }
  const parsed = parseFields(schema, { content });
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const result = await queryApi({
    method: 'PUT',
    path: apiPath.replace(':id', id.data),
    body: parsed.data,
    responseSchema: sessionRecordSchema,
  });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  forgetVisitedPages();
  return redirect({
    href: { pathname: bookingPath.replace(':id', id.data), query: { notice } },
    locale: await getLocale(),
  });
}

export async function saveIntake(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  return save(formData, saveIntakeRequestSchema, {
    apiPath: '/bookings/:id/intake',
    bookingPath: '/bookings/:id',
    notice: 'intakeSaved',
  });
}

export async function saveNotes(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const state = await save(formData, saveNotesRequestSchema, {
    apiPath: '/practitioner/bookings/:id/notes',
    bookingPath: '/practice/bookings/:id',
    notice: 'notesSaved',
  });
  // It is the client's consent that is missing, not the practitioner's own.
  return state.status === 'error' && state.error === 'consent_required'
    ? { ...state, error: 'client_consent_required' }
    : state;
}
