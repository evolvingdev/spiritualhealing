'use server';

import { consentPurposeSchema } from '@spiritualhealing/shared';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import type { SignInReason } from '@/features/auth/actions/sign-out';
import { redirect } from '@/i18n/navigation';
import { commandApi } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { checkedField } from '@/lib/forms/fields';
import { parseForm, readTextFields } from '@/lib/forms/form-data';
import { forgetVisitedPages } from '@/lib/forget-visited-pages';
import { createSupabaseServerClient } from '@/lib/supabase/server-client';

/** Withdraws one consent. The API deletes everything kept under it in the same step. */
export async function withdrawConsent(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const purpose = consentPurposeSchema.safeParse(readTextFields(formData).purpose);
  if (!purpose.success) {
    return actionError('internal_error');
  }
  const result = await commandApi({ method: 'DELETE', path: `/me/consents/${purpose.data}` });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  forgetVisitedPages();
  return redirect({
    href: { pathname: '/account/privacy', query: { notice: 'withdrawn' } },
    locale: await getLocale(),
  });
}

const deletionSchema = z.object({ understood: checkedField });

export async function deleteAccount(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const parsed = parseForm(deletionSchema, formData);
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const result = await commandApi({ method: 'DELETE', path: '/me' });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  // The account is gone; this only clears this browser's cookies.
  await (await createSupabaseServerClient()).auth.signOut({ scope: 'local' });
  return redirect({
    href: { pathname: '/sign-in', query: { reason: 'account_deleted' satisfies SignInReason } },
    locale: await getLocale(),
  });
}
