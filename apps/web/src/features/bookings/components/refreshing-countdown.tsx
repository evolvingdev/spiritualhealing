'use client';

import { useRouter } from '@/i18n/navigation';
import { HoldCountdown } from './hold-countdown';

/** For the booking's own page, which then shows what became of the hold. */
export function RefreshingCountdown({ expiresAt }: { readonly expiresAt: string }) {
  const router = useRouter();
  return (
    <HoldCountdown
      expiresAt={expiresAt}
      onExpired={() => {
        router.refresh();
      }}
    />
  );
}
