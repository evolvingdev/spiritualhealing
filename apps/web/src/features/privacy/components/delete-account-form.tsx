'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { CheckboxField } from '@/components/forms/checkbox-field';
import { SubmitButton } from '@/components/forms/submit-button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormOutcome } from '@/features/account/components/form-outcome';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { deleteAccount } from '../privacy-actions';

export function DeleteAccountForm() {
  const t = useTranslations('Privacy');
  const [state, action, isPending] = useActionState<ActionState<never>, FormData>(
    deleteAccount,
    IDLE,
  );
  return (
    <ConfirmDialog
      trigger={t('deleteAccount')}
      title={t('deleteTitle')}
      consequence={t('deleteConsequence')}
      dismissLabel={t('keepAccount')}
    >
      <FormOutcome state={state} returnTo="/account/privacy" />
      <ActionForm action={action} isPending={isPending} className="space-y-4">
        <CheckboxField
          name="understood"
          error={state.status === 'error' ? state.fieldErrors.understood : undefined}
        >
          {t('understood')}
        </CheckboxField>
        <SubmitButton variant="danger" width="full">
          {t('confirmDelete')}
        </SubmitButton>
      </ActionForm>
    </ConfirmDialog>
  );
}
