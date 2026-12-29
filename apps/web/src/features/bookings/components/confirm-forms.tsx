'use client';

import { useTranslations } from 'next-intl';
import { useActionState, useEffect } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { loadPage } from '@/lib/full-page-load';
import { createBooking, rescheduleBooking } from '../booking-actions';

export interface CreateBookingFormProps {
  readonly serviceId: string;
  readonly startsAt: string;
  readonly idempotencyKey: string;
  readonly chooserPath: string;
}

export function CreateBookingForm(fields: CreateBookingFormProps) {
  const t = useTranslations('Booking');
  const [state, action, isPending] = useActionState<ActionState<'held'>, FormData>(
    createBooking,
    IDLE,
  );
  const payUrl = state.status === 'success' ? state.values?.payUrl : undefined;
  useEffect(() => {
    if (payUrl !== undefined) {
      loadPage(payUrl);
    }
  }, [payUrl]);
  return (
    <ActionForm
      action={action}
      // Still busy until the payment page has replaced this one.
      isPending={isPending || payUrl !== undefined}
      className="space-y-4"
    >
      <FormError state={state} />
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={String(value)} />
      ))}
      <SubmitButton width="full">{t('holdTime')}</SubmitButton>
    </ActionForm>
  );
}

export interface RescheduleFormProps {
  readonly bookingId: string;
  readonly startsAt: string;
}

export function RescheduleForm({ bookingId, startsAt }: RescheduleFormProps) {
  const t = useTranslations('Booking');
  const [state, action, isPending] = useActionState<ActionState<never>, FormData>(
    rescheduleBooking,
    IDLE,
  );
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-4">
      <FormError state={state} />
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="startsAt" value={startsAt} />
      <SubmitButton width="full">{t('confirmMove')}</SubmitButton>
    </ActionForm>
  );
}
