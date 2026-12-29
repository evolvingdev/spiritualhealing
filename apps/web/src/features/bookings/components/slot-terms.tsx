'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Detail } from '@/components/ui/details-list';
import { Skeleton } from '@/components/ui/skeleton';
import { useBrowserTimeZone } from '@/lib/time/browser-time-zone';
import type { Session } from '@/lib/time/session-time';
import { WhenDetail } from './booking-summary';

export interface SlotTermsProps {
  readonly session: Session;
  /** The last moment to cancel for a full refund. Null when it has already passed. */
  readonly refundDeadline: string | null;
  /** The viewer's saved zone. Without one, the device's, as when the time was chosen. */
  readonly timeZone: string | null;
}

/** When the session is and until when it can be cancelled, on the clock the time was chosen on. */
export function SlotTerms({ session, refundDeadline, timeZone }: SlotTermsProps) {
  const t = useTranslations('Booking');
  const format = useFormatter();
  const browserTimeZone = useBrowserTimeZone();
  if (browserTimeZone === null) {
    // Written only in the browser, like the times it was chosen from.
    return (
      <div className="py-3">
        <Skeleton className="h-36" />
      </div>
    );
  }
  const viewerZone = timeZone ?? browserTimeZone;
  return (
    <>
      <WhenDetail session={session} timeZone={viewerZone} />
      <Detail name={t('cancelling')}>
        {refundDeadline === null
          ? t('noRefundSoon')
          : t('refundUntil', {
              deadline: format.dateTime(new Date(refundDeadline), {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: viewerZone,
              }),
            })}
      </Detail>
    </>
  );
}
