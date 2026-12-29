'use server';

import {
  availabilityExceptionSchema,
  createAvailabilityExceptionRequestSchema,
  weeklyAvailabilitySchema,
} from '@spiritualhealing/shared';
import { refresh } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { commandApi, queryApi } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { parseFields, readTextFields } from '@/lib/forms/form-data';
import { zonedInstant } from '@/lib/time/zoned-time';
import { findPracticeProfile } from './practice-queries';

const exceptionIdSchema = z.uuid();

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Replaces the whole week. The editor sends it as JSON, because its rows come and go. */
export async function saveWeeklyHours(
  _previous: ActionState<'hoursSaved'>,
  formData: FormData,
): Promise<ActionState<'hoursSaved'>> {
  const weeklyHours = parseJson(readTextFields(formData).weeklyHours ?? '');
  const parsed = weeklyAvailabilitySchema.safeParse({ weeklyHours });
  if (!parsed.success) {
    return actionError('invalid_hours');
  }
  const result = await queryApi({
    method: 'PUT',
    path: '/practitioner/availability',
    body: parsed.data,
    responseSchema: weeklyAvailabilitySchema,
  });
  if (!result.ok) {
    // The one rule the schema cannot check: periods on the same day must not overlap.
    return actionError(
      result.code === 'validation_error' ? 'invalid_hours' : errorKeyForApiFailure(result),
    );
  }
  refresh();
  return { status: 'success', message: 'hoursSaved' };
}

/** The typed times are read on the clocks of the practitioner's own time zone. */
export async function addAvailabilityException(
  _previous: ActionState<'exceptionAdded'>,
  formData: FormData,
): Promise<ActionState<'exceptionAdded'>> {
  const profile = await findPracticeProfile();
  if (profile === null) {
    return actionError('practitioner_profile_incomplete');
  }
  const fields = readTextFields(formData);
  const parsed = parseFields(
    createAvailabilityExceptionRequestSchema,
    {
      kind: fields.kind,
      startsAt: zonedInstant(fields.startsAt ?? '', profile.timeZone) ?? undefined,
      endsAt: zonedInstant(fields.endsAt ?? '', profile.timeZone) ?? undefined,
    },
    { endsAt: 'invalidPeriodEnd' },
  );
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const result = await queryApi({
    method: 'POST',
    path: '/practitioner/availability/exceptions',
    body: parsed.data,
    responseSchema: availabilityExceptionSchema,
  });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result), {
      fieldErrors: result.code === 'validation_error' ? { endsAt: 'invalidPeriodEnd' } : {},
    });
  }
  refresh();
  return { status: 'success', message: 'exceptionAdded' };
}

export async function removeAvailabilityException(formData: FormData): Promise<void> {
  const id = exceptionIdSchema.parse(readTextFields(formData).exceptionId);
  const result = await commandApi({
    method: 'DELETE',
    path: `/practitioner/availability/exceptions/${id}`,
  });
  // Already gone, for example removed in another tab, is what was asked for.
  const isGone = result.ok || result.code === 'not_found';
  // The page says how it went. Weekly hours that are being edited on it stay as they are.
  return redirect({
    href: {
      pathname: '/practice/availability',
      query: { notice: isGone ? 'exceptionRemoved' : 'exceptionNotRemoved' },
    },
    locale: await getLocale(),
  });
}
