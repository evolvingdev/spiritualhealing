import { firstValue, type SearchParams } from './search-params';

/**
 * The outcome of an action that ended on another page, from `?notice=`. Only the notices a page
 * lists are shown, so a link cannot put words on it.
 */
export async function readNotice<Notice extends string>(
  searchParams: SearchParams,
  allowed: readonly Notice[],
): Promise<Notice | null> {
  const value = firstValue((await searchParams).notice);
  return allowed.find((notice) => notice === value) ?? null;
}
