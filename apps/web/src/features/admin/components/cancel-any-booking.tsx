'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { cancelAnyBooking } from '../moderation-actions';

export interface CancelAnyBookingProps {
  readonly bookingId: string;
  readonly consequence: string;
}

export function CancelAnyBooking({ bookingId, consequence }: CancelAnyBookingProps) {
  const t = useTranslations('AdminBookings');
  const [state, action] = useActionState<ActionState<'cancelled'>, FormData>(
    cancelAnyBooking,
    IDLE,
  );
  return (
    <ConfirmDialog trigger={t('cancel')} title={t('cancelTitle')} dismissLabel={t('keep')}>
      <p>{consequence}</p>
      <form action={action} className="space-y-4">
        <FormError state={state} />
        <input type="hidden" name="bookingId" value={bookingId} />
        <SubmitButton variant="danger" width="full">
          {t('confirmCancel')}
        </SubmitButton>
      </form>
    </ConfirmDialog>
  );
}
