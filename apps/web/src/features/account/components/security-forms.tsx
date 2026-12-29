'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { FormField } from '@/components/forms/form-field';
import { PasswordInput } from '@/components/forms/password-input';
import { SubmitButton } from '@/components/forms/submit-button';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { changePassword, removeMfaFactor, requestEmailChange } from '../actions';
import { FormOutcome } from './form-outcome';

const SECURITY_PATH = '/account/security';

export function ChangePasswordForm() {
  const t = useTranslations();
  const [state, action] = useActionState<ActionState<'passwordChanged'>, FormData>(
    changePassword,
    IDLE,
  );
  return (
    <div className="space-y-4">
      <FormOutcome state={state} returnTo={SECURITY_PATH} />
      <form action={action} className="space-y-4" noValidate>
        {state.status === 'success' ? (
          <Alert tone="success">{t('Security.passwordChanged')}</Alert>
        ) : null}
        <FormField
          label={t('Fields.newPassword')}
          hint={t('Fields.passwordHint')}
          error={state.status === 'error' ? state.fieldErrors.password : undefined}
        >
          <PasswordInput name="password" autoComplete="new-password" required minLength={12} />
        </FormField>
        <SubmitButton>{t('Security.passwordSubmit')}</SubmitButton>
      </form>
    </div>
  );
}

export function ChangeEmailForm() {
  const t = useTranslations();
  const [state, action] = useActionState<ActionState<'emailRequested'>, FormData>(
    requestEmailChange,
    IDLE,
  );
  return (
    <div className="space-y-4">
      <FormOutcome state={state} returnTo={SECURITY_PATH} />
      <form action={action} className="space-y-4" noValidate>
        {state.status === 'success' ? (
          <Alert tone="success">{t('Security.emailRequested')}</Alert>
        ) : null}
        <FormField
          label={t('Fields.newEmail')}
          error={state.status === 'error' ? state.fieldErrors.email : undefined}
        >
          <Input
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.status === 'error' ? state.values.email : undefined}
          />
        </FormField>
        <SubmitButton>{t('Security.emailSubmit')}</SubmitButton>
      </form>
    </div>
  );
}

export function RemoveFactorButton({
  factorId,
  label,
}: {
  readonly factorId: string;
  readonly label: string;
}) {
  const t = useTranslations('Security');
  const [state, action] = useActionState<ActionState<'mfaRemoved'>, FormData>(
    removeMfaFactor,
    IDLE,
  );
  return (
    <form
      action={action}
      onSubmit={(event) => {
        // A native confirm keeps the destructive step explicit without a custom dialog.
        if (!window.confirm(t('mfaRemoveConfirm'))) {
          event.preventDefault();
        }
      }}
      className="space-y-2"
    >
      <FormOutcome state={state} returnTo={SECURITY_PATH} />
      <input type="hidden" name="factorId" value={factorId} />
      <SubmitButton variant="danger" aria-label={`${t('mfaRemove')}: ${label}`}>
        {t('mfaRemove')}
      </SubmitButton>
    </form>
  );
}
