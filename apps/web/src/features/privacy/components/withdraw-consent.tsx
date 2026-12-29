'use client';

import type { ConsentPurposeDto } from '@spiritualhealing/shared';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { SubmitButton } from '@/components/forms/submit-button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormOutcome } from '@/features/account/components/form-outcome';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { withdrawConsent } from '../privacy-actions';

/** Withdrawing is as easy as agreeing was, but it deletes data, so it says so first. */
export function WithdrawConsent({ purpose }: { readonly purpose: ConsentPurposeDto }) {
  const t = useTranslations('Privacy');
  const [state, action] = useActionState<ActionState<'withdrawn'>, FormData>(withdrawConsent, IDLE);
  return (
    <ConfirmDialog
      trigger={t('withdraw')}
      triggerLabel={t('withdrawLabel', { purpose: t(purpose) })}
      title={t('withdrawTitle')}
      dismissLabel={t('keepConsent')}
    >
      <p>{t(`${purpose}Consequence`)}</p>
      <FormOutcome state={state} returnTo="/account/privacy" />
      <form action={action}>
        <input type="hidden" name="purpose" value={purpose} />
        <SubmitButton variant="danger" width="full">
          {t('confirmWithdraw')}
        </SubmitButton>
      </form>
    </ConfirmDialog>
  );
}
