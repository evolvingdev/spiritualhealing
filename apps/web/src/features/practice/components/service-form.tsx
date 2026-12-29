'use client';

import type { PractitionerServiceResponse } from '@spiritualhealing/shared';
import { useTranslations } from 'next-intl';
import { useActionState, useId } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { paiseToRupees } from '@/lib/format/money';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { createService, updateService } from '../service-actions';

const DEFAULT_DURATION_MINUTES = 60;
const DEFAULT_BUFFER_MINUTES = 10;

/** Without a service, the form creates one. */
export function ServiceForm({ service }: { readonly service?: PractitionerServiceResponse }) {
  const t = useTranslations('PracticeServices');
  const activeId = useId();
  const [state, action, isPending] = useActionState<ActionState<never>, FormData>(
    service === undefined ? createService : updateService,
    IDLE,
  );
  const errors = state.status === 'error' ? state.fieldErrors : {};
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-6">
      <FormError state={state} />
      {service === undefined ? null : <input type="hidden" name="serviceId" value={service.id} />}
      <FormField label={t('name')} hint={t('nameHint')} error={errors.title}>
        <Input name="title" required maxLength={100} defaultValue={service?.title} />
      </FormField>
      <FormField label={t('description')} hint={t('descriptionHint')} error={errors.description}>
        <Textarea name="description" maxLength={2000} defaultValue={service?.description} />
      </FormField>
      <div className="grid gap-6 sm:grid-cols-3">
        <FormField label={t('duration')} hint={t('durationHint')} error={errors.durationMinutes}>
          <Input
            name="durationMinutes"
            type="number"
            inputMode="numeric"
            required
            min={15}
            max={180}
            step={5}
            defaultValue={service?.durationMinutes ?? DEFAULT_DURATION_MINUTES}
          />
        </FormField>
        <FormField label={t('buffer')} hint={t('bufferHint')} error={errors.bufferMinutes}>
          <Input
            name="bufferMinutes"
            type="number"
            inputMode="numeric"
            required
            min={0}
            max={60}
            step={5}
            defaultValue={service?.bufferMinutes ?? DEFAULT_BUFFER_MINUTES}
          />
        </FormField>
        <FormField label={t('price')} hint={t('priceHint')} error={errors.priceMinor}>
          <Input
            name="price"
            inputMode="decimal"
            autoComplete="off"
            required
            defaultValue={service === undefined ? undefined : paiseToRupees(service.priceMinor)}
          />
        </FormField>
      </div>
      {service === undefined ? null : (
        <div className="flex min-h-touch items-start gap-3">
          <Checkbox id={activeId} name="isActive" defaultChecked={service.isActive} />
          <Label htmlFor={activeId} className="leading-6 font-normal">
            {t('isActive')}
          </Label>
        </div>
      )}
      <SubmitButton>{service === undefined ? t('create') : t('save')}</SubmitButton>
    </ActionForm>
  );
}
