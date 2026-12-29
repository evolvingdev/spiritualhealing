import type { ClientBooking } from '@spiritualhealing/shared';
import { Video } from 'lucide-react';
import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Detail, DetailsList } from '@/components/ui/details-list';
import { PageHeader } from '@/components/ui/page-header';
import { TextLink } from '@/components/ui/text-link';
import { requireRole } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { getOwnBooking } from '@/features/bookings/booking-queries';
import { BookingStatus, WhenDetail } from '@/features/bookings/components/booking-summary';
import { CancelBooking } from '@/features/bookings/components/cancel-booking';
import { HoldCountdown } from '@/features/bookings/components/hold-countdown';
import { isRefundable } from '@/features/bookings/refundable';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/format/money';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

interface BookingPageProps {
  readonly params: Promise<{ readonly bookingId: string }>;
  readonly searchParams: SearchParams;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Booking');
  return { title: t('detailTitle') };
}

export default async function BookingPage({ params, searchParams }: BookingPageProps) {
  const { bookingId } = await params;
  await requireRole('client', `/bookings/${bookingId}`);
  const [booking, timeZone] = await Promise.all([getOwnBooking(bookingId), getViewerTimeZone()]);
  const notice = await readNotice(searchParams, ['held', 'moved']);
  const t = await getTranslations('Booking');
  const format = await getFormatter();
  return (
    <ClientMessages namespaces={['Booking']}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title={booking.serviceTitle}
          back={{ href: '/bookings', label: t('backToBookings') }}
        >
          <BookingStatus status={booking.status} />
        </PageHeader>
        {notice === 'moved' ? <Alert tone="success">{t('moved')}</Alert> : null}
        <NextStep booking={booking} timeZone={timeZone} />
        <Card>
          <DetailsList>
            <WhenDetail session={booking} timeZone={timeZone} />
            <Detail name={t('practitioner')}>
              {booking.practitioner === null ? (
                t('formerMember')
              ) : (
                <TextLink href={`/practitioners/${booking.practitioner.slug}`}>
                  {booking.practitioner.displayName}
                </TextLink>
              )}
            </Detail>
            <Detail name={t('price')}>{formatMoney(format, booking.priceMinor)}</Detail>
            <CancellationDetails booking={booking} timeZone={timeZone} />
          </DetailsList>
        </Card>
        <Changes booking={booking} />
      </div>
    </ClientMessages>
  );
}

interface BookingPartProps {
  readonly booking: ClientBooking;
  readonly timeZone: string;
}

/** What the client can do about this booking right now, if anything. */
async function NextStep({ booking, timeZone }: BookingPartProps) {
  const t = await getTranslations('Booking');
  const format = await getFormatter();
  if (booking.status === 'pending_payment' && booking.holdExpiresAt !== null) {
    const until = format.dateTime(new Date(booking.holdExpiresAt), {
      timeStyle: 'short',
      timeZone,
    });
    return (
      <Card aria-labelledby="hold-title" className="space-y-3">
        <CardTitle id="hold-title">{t('holdTitle')}</CardTitle>
        <CardDescription>{t('holdDescription', { time: until })}</CardDescription>
        <p>
          <HoldCountdown expiresAt={booking.holdExpiresAt} />
        </p>
      </Card>
    );
  }
  if (booking.status === 'expired') {
    return <Alert tone="info">{t('expiredNotice')}</Alert>;
  }
  if (booking.meetingUrl === null) {
    return null;
  }
  return (
    <Card aria-labelledby="join-title" className="space-y-4">
      <div>
        <CardTitle id="join-title">{t('joinTitle')}</CardTitle>
        <CardDescription>{t('joinDescription')}</CardDescription>
      </div>
      <Button asChild>
        <a href={booking.meetingUrl} target="_blank" rel="noopener noreferrer">
          <Video aria-hidden="true" className="size-4" />
          {t('join')}
        </a>
      </Button>
    </Card>
  );
}

async function CancellationDetails({ booking, timeZone }: BookingPartProps) {
  const t = await getTranslations('Booking');
  const format = await getFormatter();
  if (booking.status === 'cancelled') {
    return (
      <>
        {booking.cancelledBy === null ? null : (
          <Detail name={t('cancelledBy')}>{t(`party_${booking.cancelledBy}`)}</Detail>
        )}
        {booking.refundMinor === null ? null : (
          <Detail name={t('refund')}>
            {booking.refundMinor === 0 ? t('noRefund') : formatMoney(format, booking.refundMinor)}
          </Detail>
        )}
      </>
    );
  }
  if (booking.status !== 'confirmed') {
    return null;
  }
  const deadline = new Date(booking.freeCancellationUntil);
  return (
    <Detail name={t('cancelling')}>
      {isRefundable(booking)
        ? t('refundUntil', {
            deadline: format.dateTime(deadline, {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone,
            }),
          })
        : t('refundOver')}
    </Detail>
  );
}

/** Moving and cancelling. The API says which of them is still possible. */
async function Changes({ booking }: { readonly booking: ClientBooking }) {
  const t = await getTranslations('Booking');
  const format = await getFormatter();
  if (!booking.canCancel && !booking.canReschedule) {
    return null;
  }
  const isPaid = booking.status === 'confirmed';
  const isRefundPromised = isRefundable(booking);
  const consequence = !isPaid
    ? t('cancelHold')
    : isRefundPromised
      ? t('cancelWithRefund', { amount: formatMoney(format, booking.priceMinor) })
      : t('cancelWithoutRefund');
  return (
    <section aria-label={t('changes')} className="flex flex-wrap items-start gap-3">
      {booking.canReschedule && booking.practitioner !== null && booking.serviceId !== null ? (
        <Button asChild variant="secondary">
          <Link href={`/bookings/${booking.id}/reschedule`}>{t('move')}</Link>
        </Button>
      ) : null}
      {booking.canCancel ? (
        <CancelBooking
          bookingId={booking.id}
          cancelledBy="client"
          consequence={consequence}
          isRefundPromised={isRefundPromised}
        />
      ) : null}
    </section>
  );
}
