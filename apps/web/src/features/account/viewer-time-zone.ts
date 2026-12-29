import { cache } from 'react';
import { DEFAULT_TIME_ZONE } from '@/lib/time/session-time';
import { getProfile } from './profile-queries';

/** The zone this person chose for their account. Null for visitors, and until they choose one. */
export const findViewerTimeZone = cache(async (): Promise<string | null> => {
  const profile = await getProfile();
  return profile.ok ? profile.data.timeZone : null;
});

/** For signed-in pages, whose times are written on the server. */
export async function getViewerTimeZone(): Promise<string> {
  return (await findViewerTimeZone()) ?? DEFAULT_TIME_ZONE;
}
