'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { addAvailabilityException } from '../availability-actions';

/** Time off, or extra hours, on particular dates. */
export function ExceptionForm() {
  const t = useTranslations('PracticeAvailability');
  const [state, action, isPending] = useActionState<ActionState<'exceptionAdded'>, FormData>(
    addAvailabilityException,
    IDLE,
  );
  const errors = state.status === 'error' ? state.fieldErrors : {};
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-5">
      <FormError state={state} />
      {state.status === 'success' ? <Alert tone="success">{t('exceptionAdded')}</Alert> : null}
      <div className="grid gap-5 sm:grid-cols-3">
        <FormField label={t('kind')} error={errors.kind}>
          <Select name="kind" defaultValue="time_off">
            <option value="time_off">{t('time_off')}</option>
            <option value="extra_hours">{t('extra_hours')}</option>
          </Select>
        </FormField>
        <FormField label={t('from')} error={errors.startsAt}>
          <Input name="startsAt" type="datetime-local" required />
        </FormField>
        <FormField label={t('until')} error={errors.endsAt}>
          <Input name="endsAt" type="datetime-local" required />
        </FormField>
      </div>
      <SubmitButton variant="secondary">{t('addException')}</SubmitButton>
    </ActionForm>
  );
}
