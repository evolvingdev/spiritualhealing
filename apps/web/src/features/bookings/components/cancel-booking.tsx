'use client';

import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { cancelOwnBooking, cancelPracticeBooking } from '../booking-actions';

export interface CancelBookingProps {
  readonly bookingId: string;
  readonly cancelledBy: 'client' | 'practitioner';
  /** What the person cancelling is told will happen to the money. */
  readonly consequence: string;
  /** For clients: whether `consequence` promises the money back. */
  readonly isRefundPromised?: boolean;
}

/** Says what happens to the money before anything is cancelled. */
export function CancelBooking({
  bookingId,
  cancelledBy,
  consequence,
  isRefundPromised = false,
}: CancelBookingProps) {
  const t = useTranslations('Booking');
  const [state, action] = useActionState<ActionState<'cancelled'>, FormData>(
    cancelledBy === 'client' ? cancelOwnBooking : cancelPracticeBooking,
    IDLE,
  );
  return (
    <ConfirmDialog trigger={t('cancel')} title={t('cancelTitle')} dismissLabel={t('keepBooking')}>
      <p>{consequence}</p>
      <form action={action} className="space-y-4">
        <FormError state={state} />
        <input type="hidden" name="bookingId" value={bookingId} />
        <input type="hidden" name="promisedRefund" value={isRefundPromised ? 'full' : 'none'} />
        <SubmitButton variant="danger" width="full">
          {t('confirmCancel')}
        </SubmitButton>
      </form>
    </ConfirmDialog>
  );
}
