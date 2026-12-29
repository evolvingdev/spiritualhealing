'use server';

import { displayNameSchema, localeSchema, timeZoneSchema } from '@spiritualhealing/shared';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { commandApi } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { nextField } from '@/lib/forms/fields';
import { parseForm } from '@/lib/forms/form-data';
import { toSafeInternalPath } from '@/lib/security/safe-redirect';

const profileFormSchema = z.object({
  displayName: displayNameSchema,
  timeZone: timeZoneSchema,
  locale: localeSchema,
  next: nextField,
});

/** Saves the profile, then returns to what the person was doing, if they came from somewhere. */
export async function saveProfile(
  _previous: ActionState<'saved'>,
  formData: FormData,
): Promise<ActionState<'saved'>> {
  const parsed = parseForm(profileFormSchema, formData);
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const { next, ...profile } = parsed.data;
  const result = await commandApi({ method: 'PATCH', path: '/me/profile', body: profile });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  if (next !== undefined) {
    return redirect({ href: toSafeInternalPath(next), locale: await getLocale() });
  }
  return { status: 'success', message: 'saved' };
}
