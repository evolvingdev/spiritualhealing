import type { MeResponse } from '@spiritualhealing/shared';
import type { Messages } from 'next-intl';

type Role = MeResponse['roles'][number];

export interface NavigationItem {
  readonly href: string;
  readonly label: Exclude<keyof Messages['Navigation'], 'main'>;
}

interface NavigationRule extends NavigationItem {
  /** Any one of these roles shows the item. Null shows it to everyone who is signed in. */
  readonly roles: readonly Role[] | null;
}

const RULES: readonly NavigationRule[] = [
  { href: '/dashboard', label: 'dashboard', roles: ['client'] },
  { href: '/practitioners', label: 'practitioners', roles: ['client'] },
  { href: '/bookings', label: 'bookings', roles: ['client'] },
  { href: '/tracking', label: 'tracking', roles: ['client'] },
  { href: '/practice', label: 'practice', roles: ['practitioner'] },
  { href: '/admin/practitioners', label: 'admin', roles: ['admin'] },
  { href: '/account', label: 'account', roles: null },
];

/** The sections a person can use. Hiding a link is a courtesy; the API decides what is allowed. */
export function navigationFor(roles: readonly Role[]): NavigationItem[] {
  return RULES.filter((rule) => rule.roles?.some((role) => roles.includes(role)) ?? true).map(
    ({ href, label }) => ({ href, label }),
  );
}

const MAX_BAR_ITEMS = 5;

/**
 * What fits in the bar on a phone. Someone with several roles has more sections than room; the
 * directory gives way first, because the dashboard and an empty booking list both lead there.
 */
export function navigationForBar(items: readonly NavigationItem[]): readonly NavigationItem[] {
  return items.length <= MAX_BAR_ITEMS
    ? items
    : items.filter(({ label }) => label !== 'practitioners');
}

export function isCurrentSection(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
