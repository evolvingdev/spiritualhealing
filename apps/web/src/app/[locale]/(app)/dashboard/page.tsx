import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkCard } from '@/components/ui/link-card';
import { PageHeader } from '@/components/ui/page-header';
import { getProfile } from '@/features/account/profile-queries';
import { requireRole } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { listOwnBookings } from '@/features/bookings/booking-queries';
import { BookingCard } from '@/features/bookings/components/booking-summary';
import { hasConsent } from '@/features/consents/consent-queries';
import { TodaySection } from '@/features/tracking/components/today-section';
import { Link } from '@/i18n/navigation';
import { todayIn } from '@/lib/time/calendar-date';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Dashboard');
  return { title: t('title') };
}

export default async function DashboardPage() {
  await requireRole('client', '/dashboard');
  const [profile, { items }, timeZone, isTracking] = await Promise.all([
    getProfile(),
    listOwnBookings({ period: 'upcoming', limit: 1 }),
    getViewerTimeZone(),
    hasConsent('self_tracking'),
  ]);
  const name = profile.ok ? profile.data.displayName : null;
  const [next] = items;
  const t = await getTranslations('Dashboard');
  return (
    <div className="space-y-8">
      <PageHeader title={name === null ? t('welcome') : t('welcomeName', { name })} />
      <section aria-labelledby="next-title" className="space-y-4">
        <h2 id="next-title" className="text-xl font-semibold">
          {t('nextSession')}
        </h2>
        {next === undefined ? (
          <EmptyState title={t('noSessionTitle')} description={t('noSessionDescription')}>
            <Button asChild>
              <Link href="/practitioners">{t('findPractitioner')}</Link>
            </Button>
          </EmptyState>
        ) : (
          <BookingCard
            booking={next}
            personName={next.practitioner?.displayName ?? null}
            href={`/bookings/${next.id}`}
            timeZone={timeZone}
            headingLevel="h3"
          />
        )}
      </section>
      {isTracking ? <TodaySection today={todayIn(timeZone)} /> : null}
      <nav aria-label={t('more')}>
        <ul className="grid gap-4 sm:grid-cols-2">
          {(['tracking', 'practitioners'] as const).map((section) => (
            <li key={section}>
              <LinkCard
                href={`/${section}`}
                title={t(section)}
                description={t(`${section}Description`)}
              />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
