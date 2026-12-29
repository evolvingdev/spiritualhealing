'use server';

import {
  saveIntakeRequestSchema,
  saveNotesRequestSchema,
  sessionRecordSchema,
} from '@spiritualhealing/shared';
import { z } from 'zod';
import { queryApi } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { parseFields, readTextFields } from '@/lib/forms/form-data';

const bookingIdSchema = z.uuid();

/**
 * Neither action sends the text back, or refreshes the page: the form still holds it, and a
 * refresh would open a practitioner's records, and be audited, once more.
 */
async function save(
  formData: FormData,
  schema: typeof saveIntakeRequestSchema,
  toPath: (bookingId: string) => string,
): Promise<ActionState<'saved'>> {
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
    path: toPath(id.data),
    body: parsed.data,
    responseSchema: sessionRecordSchema,
  });
  return result.ok
    ? { status: 'success', message: 'saved' }
    : actionError(errorKeyForApiFailure(result));
}

export async function saveIntake(
  _previous: ActionState<'saved'>,
  formData: FormData,
): Promise<ActionState<'saved'>> {
  return save(formData, saveIntakeRequestSchema, (id) => `/bookings/${id}/intake`);
}

export async function saveNotes(
  _previous: ActionState<'saved'>,
  formData: FormData,
): Promise<ActionState<'saved'>> {
  const state = await save(
    formData,
    saveNotesRequestSchema,
    (id) => `/practitioner/bookings/${id}/notes`,
  );
  // It is the client's consent that is missing, not the practitioner's own.
  return state.status === 'error' && state.error === 'consent_required'
    ? { ...state, error: 'client_consent_required' }
    : state;
}
