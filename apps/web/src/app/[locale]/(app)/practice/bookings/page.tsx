import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pager } from '@/components/ui/pager';
import { requireRole } from '@/features/account/require-account';
import { listPracticeBookings, readBookingListRequest } from '@/features/bookings/booking-queries';
import { BookingCard } from '@/features/bookings/components/booking-summary';
import { PeriodTabs } from '@/features/bookings/components/period-tabs';
import { requirePracticeProfile } from '@/features/practice/practice-queries';
import type { SearchParams } from '@/lib/search-params';

const PATHNAME = '/practice/bookings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('PracticeBookings');
  return { title: t('title') };
}

export default async function PracticeBookingsPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('practitioner', PATHNAME);
  const { timeZone } = await requirePracticeProfile();
  const request = await readBookingListRequest(searchParams);
  const { items, nextCursor } = await listPracticeBookings(request);
  const { period, cursor } = request;
  const t = await getTranslations('PracticeBookings');
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        back={{ href: '/practice', label: t('back') }}
      />
      <PeriodTabs pathname={PATHNAME} current={period} />
      {items.length === 0 ? (
        <EmptyState title={t(`${period}EmptyTitle`)} description={t(`${period}EmptyDescription`)} />
      ) : (
        <ul className="space-y-4">
          {items.map((booking) => (
            <li key={booking.id}>
              <BookingCard
                booking={booking}
                personName={booking.client?.displayName ?? null}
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
