'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-button';
import { Input } from '@/components/ui/input';
import { FormOutcome } from '@/features/account/components/form-outcome';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { recordPayout } from '../moderation-actions';

export interface RecordPayoutFormProps {
  readonly practitionerId: string;
  /** All that is owed, as typed into the field: "1275" or "1275.50". */
  readonly due: string;
  /** Made with the page, so sending the same form twice records one transfer. */
  readonly idempotencyKey: string;
}

export function RecordPayoutForm({ practitionerId, due, idempotencyKey }: RecordPayoutFormProps) {
  const t = useTranslations('AdminPayouts');
  const [state, action, isPending] = useActionState<ActionState<never>, FormData>(
    recordPayout,
    IDLE,
  );
  const errors = state.status === 'error' ? state.fieldErrors : {};
  return (
    <div className="space-y-4">
      {/* Outside the form: it holds a form of its own, to sign in again. */}
      <FormOutcome state={state} returnTo="/admin/payouts" />
      <ActionForm action={action} isPending={isPending} className="space-y-4" autoComplete="off">
        <input type="hidden" name="practitionerId" value={practitionerId} />
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('amount')} error={errors.amountMinor}>
            <Input name="amount" inputMode="decimal" required defaultValue={due} />
          </FormField>
          <FormField
            label={t('bankReference')}
            hint={t('bankReferenceHint')}
            error={errors.bankReference}
          >
            <Input name="bankReference" required maxLength={40} />
          </FormField>
        </div>
        <SubmitButton variant="secondary">{t('record')}</SubmitButton>
      </ActionForm>
    </div>
  );
}
