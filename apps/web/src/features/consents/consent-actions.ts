'use server';

import { consentPurposeSchema, CURRENT_CONSENT_VERSIONS } from '@spiritualhealing/shared';
import { refresh } from 'next/cache';
import { z } from 'zod';
import { commandApi } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { checkedField } from '@/lib/forms/fields';
import { parseForm } from '@/lib/forms/form-data';

const grantSchema = z.object({ purpose: consentPurposeSchema, agreed: checkedField });

/** Records consent to the wording that was on the screen, by its version. */
export async function grantConsent(
  _previous: ActionState<'granted'>,
  formData: FormData,
): Promise<ActionState<'granted'>> {
  const parsed = parseForm(grantSchema, formData);
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const { purpose } = parsed.data;
  const result = await commandApi({
    method: 'PUT',
    path: `/me/consents/${purpose}`,
    body: { version: CURRENT_CONSENT_VERSIONS[purpose] },
  });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  refresh();
  return { status: 'success', message: 'granted' };
}
