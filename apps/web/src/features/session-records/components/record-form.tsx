'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Alert } from '@/components/ui/alert';
import { Textarea } from '@/components/ui/textarea';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { saveIntake, saveNotes } from '../session-record-actions';

/** The API's limits, so typing stops there instead of saving failing. */
const RECORDS = {
  intake: { action: saveIntake, maxLength: 4000 },
  notes: { action: saveNotes, maxLength: 10_000 },
} as const;

export interface RecordFormProps {
  readonly kind: keyof typeof RECORDS;
  readonly bookingId: string;
  readonly content: string | null;
}

/** What a client shares before a session, or what the practitioner notes about it. */
export function RecordForm({ kind, bookingId, content }: RecordFormProps) {
  const t = useTranslations('SessionRecords');
  const { action: save, maxLength } = RECORDS[kind];
  const [state, action, isPending] = useActionState<ActionState<'saved'>, FormData>(save, IDLE);
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-4" autoComplete="off">
      <FormError state={state} />
      {state.status === 'success' ? <Alert tone="success">{t(`${kind}Saved`)}</Alert> : null}
      <input type="hidden" name="bookingId" value={bookingId} />
      <FormField
        label={t(`${kind}Label`)}
        hint={t(`${kind}Hint`)}
        error={state.status === 'error' ? state.fieldErrors.content : undefined}
      >
        <Textarea
          name="content"
          required
          rows={10}
          maxLength={maxLength}
          defaultValue={content ?? ''}
        />
      </FormField>
      <SubmitButton>{t('save')}</SubmitButton>
    </ActionForm>
  );
}
