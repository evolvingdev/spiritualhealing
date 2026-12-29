import { cookies } from 'next/headers';
import { getServerEnv } from '@/config/server-env';
import { DEFAULT_SIGNED_IN_PATH, toSafeInternalPath } from '@/lib/security/safe-redirect';

const COOKIE_NAME = 'return-path';
const ONE_HOUR_SECONDS = 60 * 60;

/**
 * Remembers where a new member was going, across the email that confirms their address: someone
 * who signs up while booking comes back to the same time. The link itself cannot carry it.
 */
export async function rememberReturnPath(path: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, toSafeInternalPath(path), {
    httpOnly: true,
    secure: getServerEnv().isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: ONE_HOUR_SECONDS,
  });
}

/** Reads it once. Checked again, because a cookie is input like any other. */
export async function takeReturnPath(): Promise<string> {
  const cookieStore = await cookies();
  const path = cookieStore.get(COOKIE_NAME)?.value;
  if (path === undefined) {
    return DEFAULT_SIGNED_IN_PATH;
  }
  cookieStore.delete(COOKIE_NAME);
  return toSafeInternalPath(path);
}
