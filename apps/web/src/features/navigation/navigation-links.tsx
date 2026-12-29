'use client';

import {
  BriefcaseBusiness,
  CalendarDays,
  CircleUser,
  Flower2,
  House,
  Search,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/class-names';
import { isCurrentSection, type NavigationItem } from './navigation';

const ICONS: Readonly<Record<NavigationItem['label'], LucideIcon>> = {
  dashboard: House,
  practitioners: Search,
  bookings: CalendarDays,
  tracking: Flower2,
  practice: BriefcaseBusiness,
  admin: ShieldCheck,
  account: CircleUser,
};

export interface NavigationLinksProps {
  readonly items: readonly NavigationItem[];
  /** `bar` is the fixed bar at the bottom of a phone; `header` sits beside the logo. */
  readonly placement: 'bar' | 'header';
}

/** The signed-in sections. The current one is marked for sight and for screen readers. */
export function NavigationLinks({ items, placement }: NavigationLinksProps) {
  const t = useTranslations('Navigation');
  const pathname = usePathname();
  const isBar = placement === 'bar';
  return (
    <nav aria-label={t('main')}>
      <ul className={isBar ? 'flex' : 'flex flex-wrap gap-1'}>
        {items.map(({ href, label }) => {
          const Icon = ICONS[label];
          const isCurrent = isCurrentSection(pathname, href);
          return (
            <li key={href} className={isBar ? 'min-w-0 flex-1' : undefined}>
              <Link
                href={href}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'flex min-h-touch items-center font-medium hover:bg-muted',
                  isBar
                    ? 'flex-col justify-center gap-1 px-1 py-2 text-xs'
                    : 'gap-2 rounded-control px-3 text-sm',
                  isCurrent ? 'text-link' : 'text-muted-foreground',
                  isCurrent && !isBar ? 'bg-muted' : null,
                )}
              >
                <Icon aria-hidden="true" className={isBar ? 'size-5' : 'size-4'} />
                <span className={isBar ? 'max-w-full truncate' : undefined}>{t(label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
