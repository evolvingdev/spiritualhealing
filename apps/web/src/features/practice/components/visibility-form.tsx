'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { FormError, FormSuccess } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { publishPractice, unpublishPractice } from '../profile-actions';

export interface VisibilityFormProps {
  readonly isPublished: boolean;
  readonly isReady: boolean;
}

/** Shows the profile to clients, or hides it. The API checks again that it is complete. */
export function VisibilityForm({ isPublished, isReady }: VisibilityFormProps) {
  const t = useTranslations('Practice');
  const [state, action] = useActionState<ActionState<'published' | 'unpublished'>>(
    () => (isPublished ? unpublishPractice() : publishPractice()),
    IDLE,
  );
  return (
    <form action={action} className="space-y-4">
      <FormError state={state} />
      {state.status === 'success' ? (
        <FormSuccess state={state}>{t(state.message)}</FormSuccess>
      ) : null}
      {isPublished ? (
        <SubmitButton variant="secondary">{t('unpublish')}</SubmitButton>
      ) : (
        <SubmitButton disabled={!isReady}>{t('publish')}</SubmitButton>
      )}
    </form>
  );
}
