import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pager } from '@/components/ui/pager';
import { requireRole } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { listOwnBookings, readBookingListRequest } from '@/features/bookings/booking-queries';
import { BookingCard } from '@/features/bookings/components/booking-summary';
import { PeriodTabs } from '@/features/bookings/components/period-tabs';
import { Link } from '@/i18n/navigation';
import type { SearchParams } from '@/lib/search-params';

const PATHNAME = '/bookings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Booking');
  return { title: t('listTitle') };
}

export default async function BookingsPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('client', PATHNAME);
  const request = await readBookingListRequest(searchParams);
  const [{ items, nextCursor }, timeZone] = await Promise.all([
    listOwnBookings(request),
    getViewerTimeZone(),
  ]);
  const { period, cursor } = request;
  const t = await getTranslations('Booking');
  return (
    <div className="space-y-6">
      <PageHeader title={t('listTitle')} />
      <PeriodTabs pathname={PATHNAME} current={period} />
      {items.length === 0 ? (
        <EmptyState title={t(`${period}EmptyTitle`)} description={t(`${period}EmptyDescription`)}>
          <Button asChild>
            <Link href="/practitioners">{t('findPractitioner')}</Link>
          </Button>
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {items.map((booking) => (
            <li key={booking.id}>
              <BookingCard
                booking={booking}
                personName={booking.practitioner?.displayName ?? null}
                href={`${PATHNAME}/${booking.id}`}
                timeZone={timeZone}
              />
            </li>
          ))}
        </ul>
      )}
      <Pager
        pathname={PATHNAME}
        query={period === 'past' ? { period } : {}}
        isFirstPage={cursor === undefined}
        nextCursor={nextCursor}
      />
    </div>
  );
}
