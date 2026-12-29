import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/class-names';
import type { BookingListRequest } from '../booking-queries';

export interface PeriodTabsProps {
  readonly pathname: string;
  readonly current: BookingListRequest['period'];
  /** What else the address holds, such as a filter. */
  readonly query?: Readonly<Record<string, string>>;
}

/** Coming up, or already past. Links, so each list has its own address. */
export function PeriodTabs({ pathname, current, query = {} }: PeriodTabsProps) {
  const t = useTranslations('Booking');
  return (
    <nav aria-label={t('periods')}>
      <ul className="inline-flex gap-1 rounded-control border border-border bg-surface p-1">
        {(['upcoming', 'past'] as const).map((period) => (
          <li key={period}>
            <Link
              href={{ pathname, query: { ...query, ...(period === 'past' ? { period } : {}) } }}
              aria-current={period === current ? 'page' : undefined}
              className={cn(
                'flex min-h-touch items-center rounded-control px-4 font-medium',
                period === current ? 'bg-muted text-link' : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {t(period)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
