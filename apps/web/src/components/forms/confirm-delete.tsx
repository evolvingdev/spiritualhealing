'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { FormError } from './form-message';
import { SubmitButton } from './submit-button';

export interface ConfirmDeleteProps {
  readonly action: (
    previous: ActionState<never>,
    formData: FormData,
  ) => Promise<ActionState<never>>;
  /** What identifies the thing to delete. */
  readonly fields: Readonly<Record<string, string>>;
  readonly trigger: string;
  readonly triggerLabel?: string;
  readonly title: string;
  readonly consequence: string;
}

/** Deleting something for good, after saying exactly what will be lost. */
export function ConfirmDelete({
  action: remove,
  fields,
  trigger,
  triggerLabel,
  title,
  consequence,
}: ConfirmDeleteProps) {
  const t = useTranslations('Common');
  const [state, action] = useActionState<ActionState<never>, FormData>(remove, IDLE);
  return (
    <ConfirmDialog
      trigger={trigger}
      triggerLabel={triggerLabel}
      title={title}
      consequence={consequence}
      dismissLabel={t('keepIt')}
    >
      <form action={action} className="space-y-4">
        <FormError state={state} />
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <SubmitButton variant="danger" width="full">
          {t('deleteForGood')}
        </SubmitButton>
      </form>
    </ConfirmDialog>
  );
}
