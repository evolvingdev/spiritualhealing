'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useRouter } from '@/i18n/navigation';

const SECOND_MS = 1000;
const SECONDS_PER_MINUTE = 60;

/** Minutes and seconds left to pay. When none are left, the page shows what became of the hold. */
export function HoldCountdown({ expiresAt }: { readonly expiresAt: string }) {
  const t = useTranslations('Booking');
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  useEffect(() => {
    const expiry = Date.parse(expiresAt);
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((expiry - Date.now()) / SECOND_MS));
      setSecondsLeft(left);
      if (left === 0) {
        clearInterval(timer);
        router.refresh();
      }
    }, SECOND_MS);
    return () => {
      clearInterval(timer);
    };
  }, [expiresAt, router]);
  if (secondsLeft === null) {
    return null;
  }
  const minutes = Math.floor(secondsLeft / SECONDS_PER_MINUTE);
  const seconds = String(secondsLeft % SECONDS_PER_MINUTE).padStart(2, '0');
  // A timer is not announced every second; screen readers read it on request.
  return (
    <span role="timer" className="font-medium tabular-nums">
      {t('timeLeft', { time: `${String(minutes)}:${seconds}` })}
    </span>
  );
}
