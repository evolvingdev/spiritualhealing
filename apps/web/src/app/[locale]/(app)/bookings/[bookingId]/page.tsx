import type { ClientBooking } from '@spiritualhealing/shared';
import { Video } from 'lucide-react';
import type { Metadata } from 'next';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { Alert } from '@/components/ui/alert';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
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
import { RefreshingCountdown } from '@/features/bookings/components/refreshing-countdown';
import { isRefundable } from '@/features/bookings/refundable';
import { findReceipt } from '@/features/payments/payment-queries';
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
  const notice = await readNotice(searchParams, [
    'paid',
    'moved',
    'cancelled',
    'changed',
    'intakeSaved',
  ]);
  // Only a booking that was given up can have been paid for or not. Its receipt tells.
  const isGivenUp = booking.status === 'expired' || booking.status === 'cancelled';
  const receipt = isGivenUp ? await findReceipt(booking.id) : null;
  const isPaid =
    receipt !== null || booking.status === 'confirmed' || booking.status === 'completed';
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
        <Notice notice={notice} status={booking.status} />
        <NextStep booking={booking} timeZone={timeZone} isPaid={isPaid} />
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
        <Papers booking={booking} isPaid={isPaid} />
        <Changes booking={booking} />
      </div>
    </ClientMessages>
  );
}

interface BookingPartProps {
  readonly booking: ClientBooking;
  readonly timeZone: string;
}

interface NoticeProps {
  readonly notice: 'paid' | 'moved' | 'cancelled' | 'changed' | 'intakeSaved' | null;
  readonly status: ClientBooking['status'];
}

/**
 * What the client just did. The address only says which message to look at; whether it is shown
 * depends on what the API says of the booking, so an old or forged link claims nothing.
 */
async function Notice({ notice, status }: NoticeProps) {
  const t = await getTranslations('Booking');
  if (notice === null) {
    return null;
  }
  if (notice === 'changed') {
    return <AnnouncedAlert tone="error">{t('changed')}</AnnouncedAlert>;
  }
  const isTrue = status === (notice === 'cancelled' ? 'cancelled' : 'confirmed');
  return isTrue ? <AnnouncedAlert tone="success">{t(notice)}</AnnouncedAlert> : null;
}

/** What the client can do about this booking right now, if anything. */
async function NextStep({
  booking,
  timeZone,
  isPaid,
}: BookingPartProps & { readonly isPaid: boolean }) {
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
          <RefreshingCountdown expiresAt={booking.holdExpiresAt} />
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
    return <Alert tone="info">{t(isPaid ? 'paidTooLate' : 'expiredNotice')}</Alert>;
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
async function Papers({
  booking,
  isPaid,
}: {
  readonly booking: ClientBooking;
  readonly isPaid: boolean;
}) {
  const t = await getTranslations('Booking');
  const hasSession = booking.status === 'confirmed' || booking.status === 'completed';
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
  const isConfirmed = booking.status === 'confirmed';
  const expectedRefundMinor = isRefundable(booking) ? booking.priceMinor : 0;
  const consequence = !isConfirmed
    ? t('cancelHold')
    : expectedRefundMinor > 0
      ? t('cancelWithRefund', { amount: formatMoney(format, expectedRefundMinor) })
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
          consequence={consequence}
          expected={{
            expectedStatus: isConfirmed ? 'confirmed' : 'pending_payment',
            expectedRefundMinor,
          }}
        />
      ) : null}
    </section>
  );
}
