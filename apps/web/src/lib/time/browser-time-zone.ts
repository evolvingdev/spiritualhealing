'use client';

import { useSyncExternalStore } from 'react';

/** The zone never changes while a page is open, so there is nothing to listen to. */
const subscribe = () => () => undefined;

/** The device's IANA time zone. Null while rendering on the server, which cannot know it. */
export function useBrowserTimeZone(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => new Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => null,
  );
}
