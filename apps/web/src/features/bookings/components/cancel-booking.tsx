'use client';

import type { CancelBookingRequest } from '@spiritualhealing/shared';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { cancelOwnBooking, cancelPracticeBooking } from '../booking-actions';

export interface CancelBookingProps {
  readonly bookingId: string;
  /** What the person cancelling is told will happen to the money. */
  readonly consequence: string;
  /** For clients: `consequence` in the API's terms. Without it, the practitioner is cancelling. */
  readonly expected?: CancelBookingRequest;
}

/** Says what happens to the money before anything is cancelled. */
export function CancelBooking({ bookingId, consequence, expected }: CancelBookingProps) {
  const t = useTranslations('Booking');
  const [state, action] = useActionState<ActionState<never>, FormData>(
    expected === undefined ? cancelPracticeBooking : cancelOwnBooking,
    IDLE,
  );
  return (
    <ConfirmDialog
      trigger={t('cancel')}
      title={t('cancelTitle')}
      consequence={consequence}
      dismissLabel={t('keepBooking')}
    >
      <form action={action} className="space-y-4">
        <FormError state={state} />
        <input type="hidden" name="bookingId" value={bookingId} />
        {Object.entries(expected ?? {}).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={String(value)} />
        ))}
        <SubmitButton variant="danger" width="full">
          {t('confirmCancel')}
        </SubmitButton>
      </form>
    </ConfirmDialog>
  );
}
