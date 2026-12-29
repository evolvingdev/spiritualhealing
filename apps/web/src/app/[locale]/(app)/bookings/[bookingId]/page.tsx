import type { ClientBooking } from '@spiritualhealing/shared';
import { Video } from 'lucide-react';
import type { Metadata } from 'next';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Detail, DetailsList } from '@/components/ui/details-list';
import { LinkCard } from '@/components/ui/link-card';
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
import { getPathname, Link } from '@/i18n/navigation';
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
  const notice = await readNotice(searchParams, ['paid', 'moved']);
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
        {notice === 'paid' ? <PaymentOutcome status={booking.status} /> : null}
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
        <Papers booking={booking} />
        <Changes booking={booking} />
      </div>
    </ClientMessages>
  );
}

interface BookingPartProps {
  readonly booking: ClientBooking;
  readonly timeZone: string;
}

/** After paying: what the API says became of it, whatever the address claims. */
async function PaymentOutcome({ status }: Pick<ClientBooking, 'status'>) {
  const t = await getTranslations('Booking');
  if (status === 'confirmed') {
    return <Alert tone="success">{t('paid')}</Alert>;
  }
  return status === 'expired' || status === 'cancelled' ? (
    <Alert tone="info">{t('paidTooLate')}</Alert>
  ) : null;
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
        <Button asChild>
          {/* Not an in-app link: the payment page needs a full load for its own security policy. */}
          <a href={getPathname({ href: `/bookings/${booking.id}/pay`, locale: await getLocale() })}>
            {t('payNow', { amount: formatMoney(format, booking.priceMinor) })}
          </a>
        </Button>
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
            {booking.refundMinor === 0
              ? t('noRefund')
              : t('refundAmount', { amount: formatMoney(format, booking.refundMinor) })}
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

/** What goes with the session: the client's own words beforehand, and the receipt. */
async function Papers({ booking }: { readonly booking: ClientBooking }) {
  const t = await getTranslations('Booking');
  const hasSession = booking.status === 'confirmed' || booking.status === 'completed';
  const isPaid = hasSession || (booking.status === 'cancelled' && (booking.refundMinor ?? 0) > 0);
  const papers = [
    ...(hasSession ? (['intake'] as const) : []),
    ...(isPaid ? (['receipt'] as const) : []),
  ];
  return papers.length === 0 ? null : (
    <ul className="grid gap-4 sm:grid-cols-2">
      {papers.map((paper) => (
        <li key={paper}>
          <LinkCard
            href={`/bookings/${booking.id}/${paper}`}
            title={t(paper)}
            description={t(`${paper}Description`)}
          />
        </li>
      ))}
    </ul>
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
