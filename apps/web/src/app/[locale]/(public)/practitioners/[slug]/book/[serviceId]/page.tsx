import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Detail, DetailsList } from '@/components/ui/details-list';
import { PageHeader } from '@/components/ui/page-header';
import { TextLink } from '@/components/ui/text-link';
import { getMe } from '@/features/account/account-queries';
import { requireAccount } from '@/features/account/require-account';
import { findViewerTimeZone } from '@/features/account/viewer-time-zone';
import { findChosenSlot, refundDeadline, type ChosenSlot } from '@/features/bookings/chosen-slot';
import { WhenDetail } from '@/features/bookings/components/booking-summary';
import { CreateBookingForm } from '@/features/bookings/components/confirm-forms';
import { SlotChooser } from '@/features/bookings/components/slot-chooser';
import { getPractitioner, getService } from '@/features/directory/directory-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/format/money';
import { readNotice } from '@/lib/notice';
import { firstValue, type SearchParams } from '@/lib/search-params';

interface BookPageProps {
  readonly params: Promise<{ readonly slug: string; readonly serviceId: string }>;
  readonly searchParams: SearchParams;
}

export async function generateMetadata({ params }: BookPageProps): Promise<Metadata> {
  const { slug, serviceId } = await params;
  const service = await getService(slug, serviceId);
  const t = await getTranslations('Booking');
  return { title: t('bookService', { service: service.title }) };
}

export default async function BookPage({ params, searchParams }: BookPageProps) {
  const { slug, serviceId } = await params;
  const pathname = `/practitioners/${slug}/book/${serviceId}`;
  const query = await searchParams;
  const [practitioner, service] = await Promise.all([
    getPractitioner(slug),
    getService(slug, serviceId),
  ]);
  const start = firstValue(query.start);
  const slot = await findChosenSlot(slug, serviceId, start);
  const isTaken =
    (await readNotice(searchParams, ['taken'])) !== null || (start !== undefined && slot === null);
  const t = await getTranslations('Booking');
  const format = await getFormatter();
  const terms = t('serviceTerms', {
    practitioner: practitioner.displayName,
    price: formatMoney(format, service.priceMinor),
    minutes: service.durationMinutes,
  });
  if (slot !== null) {
    return (
      <Review
        slot={slot}
        pathname={pathname}
        serviceId={serviceId}
        serviceTitle={service.title}
        practitionerName={practitioner.displayName}
        price={formatMoney(format, service.priceMinor)}
      />
    );
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={service.title}
        description={terms}
        back={{ href: `/practitioners/${slug}`, label: t('backToPractitioner') }}
      />
      {isTaken ? <Alert tone="error">{t('taken')}</Alert> : null}
      <Card>
        <SlotChooser
          slug={slug}
          serviceId={serviceId}
          page={firstValue(query.page)}
          timeZone={await findViewerTimeZone()}
          pathname={pathname}
        />
      </Card>
    </div>
  );
}

interface ReviewProps {
  readonly slot: ChosenSlot;
  readonly pathname: string;
  readonly serviceId: string;
  readonly serviceTitle: string;
  readonly practitionerName: string;
  readonly price: string;
}

/** Everything the client agrees to, before anything is held or paid. */
async function Review({
  slot,
  pathname,
  serviceId,
  serviceTitle,
  practitionerName,
  price,
}: ReviewProps) {
  const t = await getTranslations('Booking');
  const returnTo = `${pathname}?${new URLSearchParams({ start: slot.startsAt }).toString()}`;
  const me = await getMe();
  const isSignedOut = !me.ok && me.code === 'authentication_required';
  if (!isSignedOut) {
    // Finish verification or the terms now, rather than have the booking refused afterwards.
    await requireAccount({ returnTo });
  }
  const timeZone = (await findViewerTimeZone()) ?? slot.practitionerTimeZone;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t('reviewTitle')} description={t('reviewDescription')} />
      <Card className="space-y-5">
        <DetailsList>
          <Detail name={t('session')}>{serviceTitle}</Detail>
          <Detail name={t('practitioner')}>{practitionerName}</Detail>
          <WhenDetail session={slot} timeZone={timeZone} />
          <Detail name={t('price')}>{price}</Detail>
          <RefundDetail slot={slot} timeZone={timeZone} />
        </DetailsList>
        {isSignedOut ? (
          <div className="space-y-3">
            <p className="text-muted-foreground">{t('signInFirst')}</p>
            <Button asChild width="full">
              <Link href={{ pathname: '/sign-in', query: { next: returnTo } }}>
                {t('signInToBook')}
              </Link>
            </Button>
            <Button asChild variant="secondary" width="full">
              <Link href={{ pathname: '/sign-up', query: { next: returnTo } }}>
                {t('createAccount')}
              </Link>
            </Button>
          </div>
        ) : (
          <ClientMessages namespaces={['Booking']}>
            <CreateBookingForm
              serviceId={serviceId}
              startsAt={slot.startsAt}
              idempotencyKey={crypto.randomUUID()}
              chooserPath={pathname}
            />
          </ClientMessages>
        )}
        <p className="text-center">
          <TextLink href={pathname} className="inline-flex min-h-touch items-center">
            {t('chooseAnother')}
          </TextLink>
        </p>
      </Card>
    </div>
  );
}

async function RefundDetail({
  slot,
  timeZone,
}: {
  readonly slot: ChosenSlot;
  readonly timeZone: string;
}) {
  const t = await getTranslations('Booking');
  const format = await getFormatter();
  const deadline = refundDeadline(slot);
  return (
    <Detail name={t('cancelling')}>
      {deadline === null
        ? t('noRefundSoon')
        : t('refundUntil', {
            deadline: format.dateTime(deadline, {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone,
            }),
          })}
    </Detail>
  );
}
