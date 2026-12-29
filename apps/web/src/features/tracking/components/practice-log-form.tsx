'use client';

import type { Practice } from '@spiritualhealing/shared';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { FormError, FormSuccess } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { useResetOnSuccess } from '@/lib/forms/reset-on-success';
import { logPractice } from '../tracking-actions';

const FEELINGS = ['excellent', 'good', 'fair', 'poor'] as const;
const SCORES = ['clarity', 'peace', 'gratitude'] as const;
const SCORE_VALUES = Array.from({ length: 10 }, (_, index) => index + 1);
const TEXTS = ['insights', 'challenges', 'notes'] as const;

export interface PracticeLogFormProps {
  readonly practice: Pick<Practice, 'id' | 'targetMinutes'>;
  /** Today where this person lives. */
  readonly today: string;
}

/** Two fields are enough. Everything about how it felt is there for those who want it. */
export function PracticeLogForm({ practice, today }: PracticeLogFormProps) {
  const t = useTranslations('Practices');
  const [state, action, isPending] = useActionState<ActionState<'logged'>, FormData>(
    logPractice,
    IDLE,
  );
  const errors = state.status === 'error' ? state.fieldErrors : {};
  const form = useResetOnSuccess(state);
  return (
    <ActionForm
      ref={form}
      action={action}
      isPending={isPending}
      className="space-y-5"
      autoComplete="off"
    >
      <FormError state={state} />
      <FormSuccess state={state}>{t('logged')}</FormSuccess>
      <input type="hidden" name="practiceId" value={practice.id} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label={t('date')} error={errors.date}>
          <Input name="date" type="date" required max={today} defaultValue={today} />
        </FormField>
        <FormField label={t('durationMinutes')} error={errors.durationMinutes}>
          <Input
            name="durationMinutes"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={1440}
            defaultValue={practice.targetMinutes}
          />
        </FormField>
      </div>
      <details className="group rounded-control border border-border px-4">
        <summary className="flex min-h-touch cursor-pointer items-center justify-between gap-3 font-medium">
          {t('howItFelt')}
          <ChevronDown
            aria-hidden="true"
            className="size-5 shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="space-y-5 pt-2 pb-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label={t('mood')} error={errors.mood}>
              <Select name="mood" defaultValue="">
                <option value="">{t('notSaid')}</option>
                {FEELINGS.map((feeling) => (
                  <option key={feeling} value={feeling}>
                    {t(`mood_${feeling}`)}
                  </option>
                ))}
              </Select>
            </FormField>
            {SCORES.map((score) => (
              <FormField key={score} label={t(score)} error={errors[score]}>
                <Select name={score} defaultValue="">
                  <option value="">{t('notSaid')}</option>
                  {SCORE_VALUES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </FormField>
            ))}
          </div>
          {TEXTS.map((text) => (
            <FormField key={text} label={t(text)} error={errors[text]}>
              <Textarea name={text} rows={3} maxLength={2000} />
            </FormField>
          ))}
        </div>
      </details>
      <SubmitButton>{t('log')}</SubmitButton>
    </ActionForm>
  );
}
