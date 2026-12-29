import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Card } from '@/components/ui/card';
import { Detail, DetailsList } from '@/components/ui/details-list';
import { LinkCard } from '@/components/ui/link-card';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';
import { getPracticeBooking } from '@/features/bookings/booking-queries';
import { BookingStatus, WhenDetail } from '@/features/bookings/components/booking-summary';
import { CancelBooking } from '@/features/bookings/components/cancel-booking';
import { requirePracticeProfile } from '@/features/practice/practice-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { formatMoney } from '@/lib/format/money';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Booking');
  return { title: t('detailTitle') };
}

export default async function PracticeBookingPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly bookingId: string }>;
  readonly searchParams: SearchParams;
}) {
  const { bookingId } = await params;
  await requireRole('practitioner', `/practice/bookings/${bookingId}`);
  const [booking, { timeZone }] = await Promise.all([
    getPracticeBooking(bookingId),
    requirePracticeProfile(),
  ]);
  const notice = await readNotice(searchParams, ['cancelled', 'changed', 'notesSaved']);
  const t = await getTranslations('Booking');
  const format = await getFormatter();
  const price = formatMoney(format, booking.priceMinor);
  return (
    <ClientMessages namespaces={['Booking']}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title={booking.serviceTitle}
          back={{ href: '/practice/bookings', label: t('backToBookings') }}
        >
          <BookingStatus status={booking.status} />
        </PageHeader>
        {notice === null ? null : (
          <AnnouncedAlert tone={notice === 'changed' ? 'error' : 'success'}>
            {t(notice)}
          </AnnouncedAlert>
        )}
        <Card>
          <DetailsList>
            <WhenDetail session={booking} timeZone={timeZone} />
            <Detail name={t('client')}>{booking.client?.displayName ?? t('formerMember')}</Detail>
            <Detail name={t('price')}>{price}</Detail>
            {booking.cancelledBy === null ? null : (
              <Detail name={t('cancelledBy')}>{t(`party_${booking.cancelledBy}`)}</Detail>
            )}
          </DetailsList>
        </Card>
        {booking.status === 'confirmed' || booking.status === 'completed' ? (
          <LinkCard
            href={`/practice/bookings/${booking.id}/records`}
            title={t('records')}
            description={t('recordsDescription')}
            prefetch={false}
          />
        ) : null}
        {booking.canCancel ? (
          <CancelBooking
            bookingId={booking.id}
            consequence={t('practitionerCancels', { amount: price })}
          />
        ) : null}
      </div>
    </ClientMessages>
  );
}
