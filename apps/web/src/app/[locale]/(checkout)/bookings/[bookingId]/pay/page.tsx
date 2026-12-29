import type { Metadata } from 'next';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { AuthShell } from '@/components/brand/auth-shell';
import { FullPageRedirect } from '@/components/full-page-redirect';
import { Detail, DetailsList } from '@/components/ui/details-list';
import { requireRole } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { getOwnBooking } from '@/features/bookings/booking-queries';
import { WhenDetail } from '@/features/bookings/components/booking-summary';
import { Checkout } from '@/features/payments/components/checkout';
import { ClientMessages } from '@/i18n/client-messages';
import { getPathname } from '@/i18n/navigation';
import { formatMoney } from '@/lib/format/money';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Payment');
  return { title: t('title') };
}

/**
 * The payment page has its own security policy (`lib/security/payment-page.ts`). A browser keeps
 * the policy a tab was loaded with, so every link to and from this page is a plain `<a>`, and the
 * page has no navigation: nothing else ever runs under the wider policy.
 */
export default async function PayPage({
  params,
}: {
  readonly params: Promise<{ readonly bookingId: string }>;
}) {
  const { bookingId } = await params;
  await requireRole('client', `/bookings/${bookingId}/pay`);
  const [booking, timeZone, locale, t, format] = await Promise.all([
    getOwnBooking(bookingId),
    getViewerTimeZone(),
    getLocale(),
    getTranslations(),
    getFormatter(),
  ]);
  const bookingUrl = getPathname({ href: `/bookings/${booking.id}`, locale });
  if (booking.status !== 'pending_payment' || booking.holdExpiresAt === null) {
    // Not `redirect()`: inside the app that would move on without loading the next page.
    return (
      <AuthShell title={t('Payment.title')} hasLocaleSwitcher={false}>
        <FullPageRedirect url={bookingUrl} label={t('Payment.seeBooking')} />
      </AuthShell>
    );
  }
  const price = formatMoney(format, booking.priceMinor);
  return (
    <AuthShell title={t('Payment.title')} hasLocaleSwitcher={false}>
      <ClientMessages namespaces={['Booking', 'Payment']}>
        <div className="space-y-5">
          <DetailsList>
            <Detail name={t('Booking.session')}>{booking.serviceTitle}</Detail>
            <WhenDetail session={booking} timeZone={timeZone} />
            <Detail name={t('Booking.price')}>{price}</Detail>
          </DetailsList>
          <Checkout
            bookingId={booking.id}
            payLabel={t('Payment.pay', { amount: price })}
            deadlineLabel={t('Payment.payBy', {
              time: format.dateTime(new Date(booking.holdExpiresAt), {
                timeStyle: 'short',
                timeZone,
              }),
            })}
            holdExpiresAt={booking.holdExpiresAt}
            bookingUrl={bookingUrl}
          />
          <p className="text-sm text-muted-foreground">{t('Payment.secure')}</p>
          <p className="text-center">
            <a
              href={bookingUrl}
              className="inline-flex min-h-touch items-center text-link underline underline-offset-4 hover:no-underline"
            >
              {t('Payment.back')}
            </a>
          </p>
        </div>
      </ClientMessages>
    </AuthShell>
  );
}
