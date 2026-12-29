'use client';

import type { MoodEntry } from '@spiritualhealing/shared';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { saveMood } from '../tracking-actions';

const SCORES = ['mood', 'energy', 'stress'] as const;
/** The middle of the scale: a place to start from, not a suggestion. */
const DEFAULT_SCORE = 5;
const DEFAULT_SLEEP_HOURS = 7;

export interface MoodFormProps {
  readonly date: string;
  /** What was recorded for that day, if anything. Saving again replaces it. */
  readonly entry: MoodEntry | undefined;
}

export function MoodForm({ date, entry }: MoodFormProps) {
  const t = useTranslations('Mood');
  const [state, action, isPending] = useActionState<ActionState<'moodSaved'>, FormData>(
    saveMood,
    IDLE,
  );
  const errors = state.status === 'error' ? state.fieldErrors : {};
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-6" autoComplete="off">
      <FormError state={state} />
      {state.status === 'success' ? <Alert tone="success">{t('moodSaved')}</Alert> : null}
      <input type="hidden" name="date" value={date} />
      {SCORES.map((score) => (
        <FormField key={score} label={t(score)} error={errors[score]}>
          <Slider
            name={score}
            min={1}
            max={10}
            step={1}
            defaultValue={entry?.[score] ?? DEFAULT_SCORE}
            lowLabel={t(`${score}Low`)}
            highLabel={t(`${score}High`)}
          />
        </FormField>
      ))}
      <FormField label={t('sleepHours')} error={errors.sleepHours}>
        <Slider
          name="sleepHours"
          min={0}
          max={14}
          step={0.5}
          defaultValue={entry?.sleepHours ?? DEFAULT_SLEEP_HOURS}
          lowLabel={t('sleepLow')}
          highLabel={t('sleepHigh')}
        />
      </FormField>
      <FormField label={t('activities')} hint={t('activitiesHint')} error={errors.activities}>
        <Input name="activities" defaultValue={entry?.activities.join(', ')} />
      </FormField>
      <FormField label={t('notes')} error={errors.notes}>
        <Textarea name="notes" rows={4} maxLength={2000} defaultValue={entry?.notes ?? ''} />
      </FormField>
      <SubmitButton>{entry === undefined ? t('save') : t('saveAgain')}</SubmitButton>
    </ActionForm>
  );
}
