'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent, useState } from 'react';

const SECOND_MS = 1000;
const SECONDS_PER_MINUTE = 60;
/** This device's clock may be ahead of the server's: ask again until the hold really is over. */
const SECONDS_BETWEEN_CHECKS = 5;

export interface HoldCountdownProps {
  readonly expiresAt: string;
  /** Called when no time is left, and every few seconds after that while this is still shown. */
  readonly onExpired: () => void;
}

/** Minutes and seconds left to pay. */
export function HoldCountdown({ expiresAt, onExpired }: HoldCountdownProps) {
  const t = useTranslations('Booking');
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const notify = useEffectEvent(onExpired);
  useEffect(() => {
    const expiry = Date.parse(expiresAt);
    const timer = setInterval(() => {
      const left = Math.ceil((expiry - Date.now()) / SECOND_MS);
      setSecondsLeft(Math.max(0, left));
      if (left <= 0 && left % SECONDS_BETWEEN_CHECKS === 0) {
        notify();
      }
    }, SECOND_MS);
    return () => {
      clearInterval(timer);
    };
  }, [expiresAt]);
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
