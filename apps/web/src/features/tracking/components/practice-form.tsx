'use client';

import type { Practice } from '@spiritualhealing/shared';
import { useTranslations } from 'next-intl';
import { useActionState, useId } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { savePractice } from '../tracking-actions';

const PRACTICE_TYPES: readonly Practice['type'][] = [
  'meditation',
  'prayer',
  'chanting',
  'breathwork',
  'yoga',
  'journaling',
  'nature',
  'service',
  'other',
];

const DEFAULT_MINUTES = 15;

/** Without a practice, the form creates one. */
export function PracticeForm({ practice }: { readonly practice?: Practice }) {
  const t = useTranslations('Practices');
  const activeId = useId();
  const [state, action, isPending] = useActionState<ActionState<never>, FormData>(
    savePractice,
    IDLE,
  );
  const errors = state.status === 'error' ? state.fieldErrors : {};
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-6" autoComplete="off">
      <FormError state={state} />
      {practice === undefined ? null : (
        <input type="hidden" name="practiceId" value={practice.id} />
      )}
      <FormField label={t('name')} hint={t('nameHint')} error={errors.name}>
        <Input name="name" required maxLength={80} defaultValue={practice?.name} />
      </FormField>
      <div className="grid gap-6 sm:grid-cols-3">
        <FormField label={t('type')} error={errors.type}>
          <Select name="type" defaultValue={practice?.type ?? 'meditation'}>
            {PRACTICE_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`type_${type}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={t('frequency')} error={errors.frequency}>
          <Select name="frequency" defaultValue={practice?.frequency ?? 'daily'}>
            <option value="daily">{t('daily')}</option>
            <option value="weekly">{t('weekly')}</option>
          </Select>
        </FormField>
        <FormField label={t('targetMinutes')} error={errors.targetMinutes}>
          <Input
            name="targetMinutes"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={1440}
            defaultValue={practice?.targetMinutes ?? DEFAULT_MINUTES}
          />
        </FormField>
      </div>
      <FormField label={t('description')} error={errors.description}>
        <Textarea
          name="description"
          rows={4}
          maxLength={2000}
          defaultValue={practice?.description ?? ''}
        />
      </FormField>
      {practice === undefined ? null : (
        <div className="flex min-h-touch items-start gap-3">
          <Checkbox id={activeId} name="isActive" defaultChecked={practice.isActive} />
          <Label htmlFor={activeId} className="leading-6 font-normal">
            {t('isActive')}
          </Label>
        </div>
      )}
      <SubmitButton>{practice === undefined ? t('create') : t('save')}</SubmitButton>
    </ActionForm>
  );
}
