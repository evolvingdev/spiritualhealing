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
  /** Tells this booking's button from the others: when the session is. */
  readonly session: string;
  /** The list to come back to, with its filter and page. */
  readonly returnTo: string;
  readonly consequence: string;
}

export function CancelAnyBooking({
  bookingId,
  session,
  returnTo,
  consequence,
}: CancelAnyBookingProps) {
  const t = useTranslations('AdminBookings');
  const [state, action] = useActionState<ActionState<never>, FormData>(cancelAnyBooking, IDLE);
  return (
    <ConfirmDialog
      trigger={t('cancel')}
      triggerLabel={t('cancelLabel', { session })}
      title={t('cancelTitle')}
      consequence={consequence}
      dismissLabel={t('keep')}
    >
      <form action={action} className="space-y-4">
        <FormError state={state} />
        <input type="hidden" name="bookingId" value={bookingId} />
        <input type="hidden" name="returnTo" value={returnTo} />
        <SubmitButton variant="danger" width="full">
          {t('confirmCancel')}
        </SubmitButton>
      </form>
    </ConfirmDialog>
  );
}
