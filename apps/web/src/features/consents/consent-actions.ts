'use server';

import { consentPurposeSchema, CURRENT_CONSENT_VERSIONS } from '@spiritualhealing/shared';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { commandApi } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { checkedField, nextField } from '@/lib/forms/fields';
import { parseForm } from '@/lib/forms/form-data';
import { toSafeInternalPath } from '@/lib/security/safe-redirect';

const grantSchema = z.object({
  purpose: consentPurposeSchema,
  agreed: checkedField,
  /** The page that asked, which then shows what consent was needed for. */
  returnTo: nextField,
});

/** Records consent to the wording that was on the screen, by its version. */
export async function grantConsent(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const parsed = parseForm(grantSchema, formData);
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const { purpose, returnTo } = parsed.data;
  const result = await commandApi({
    method: 'PUT',
    path: `/me/consents/${purpose}`,
    body: { version: CURRENT_CONSENT_VERSIONS[purpose] },
  });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  return redirect({
    href: { pathname: toSafeInternalPath(returnTo), query: { notice: 'consentGiven' } },
    locale: await getLocale(),
  });
}
