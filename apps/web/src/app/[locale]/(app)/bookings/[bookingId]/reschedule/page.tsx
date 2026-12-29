import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DetailsList } from '@/components/ui/details-list';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { TextLink } from '@/components/ui/text-link';
import { requireRole } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { getOwnBooking } from '@/features/bookings/booking-queries';
import { findChosenSlot } from '@/features/bookings/chosen-slot';
import { WhenDetail } from '@/features/bookings/components/booking-summary';
import { RescheduleForm } from '@/features/bookings/components/confirm-forms';
import { SlotChooser } from '@/features/bookings/components/slot-chooser';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { readNotice } from '@/lib/notice';
import { firstValue, type SearchParams } from '@/lib/search-params';

interface ReschedulePageProps {
  readonly params: Promise<{ readonly bookingId: string }>;
  readonly searchParams: SearchParams;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Booking');
  return { title: t('moveTitle') };
}

export default async function ReschedulePage({ params, searchParams }: ReschedulePageProps) {
  const { bookingId } = await params;
  const bookingPath = `/bookings/${bookingId}`;
  const pathname = `${bookingPath}/reschedule`;
  await requireRole('client', pathname);
  const [booking, timeZone, t] = await Promise.all([
    getOwnBooking(bookingId),
    getViewerTimeZone(),
    getTranslations('Booking'),
  ]);
  const back = { href: bookingPath, label: t('backToBooking') };
  const { practitioner, serviceId } = booking;
  if (!booking.canReschedule || practitioner === null || serviceId === null) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title={t('moveTitle')} />
        <EmptyState title={t('cannotMoveTitle')} description={t('cannotMoveDescription')}>
          <Button asChild variant="secondary">
            <Link href={back.href}>{back.label}</Link>
          </Button>
        </EmptyState>
      </div>
    );
  }
  const query = await searchParams;
  const choice = await findChosenSlot(practitioner.slug, serviceId, firstValue(query.start));
  const isTaken = choice.state === 'taken' || (await readNotice(searchParams, ['taken'])) !== null;
  if (choice.state === 'free') {
    const { slot } = choice;
    const lengthMs = Date.parse(booking.endsAt) - Date.parse(booking.startsAt);
    const endsAt = new Date(Date.parse(slot.startsAt) + lengthMs);
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader title={t('confirmMoveTitle')} description={t('moveOnce')} />
        <Card className="space-y-5">
          <DetailsList>
            {/* A booking keeps its own length, even if the service has changed since. */}
            <WhenDetail session={{ startsAt: slot.startsAt, endsAt }} timeZone={timeZone} />
          </DetailsList>
          <ClientMessages namespaces={['Booking']}>
            <RescheduleForm bookingId={bookingId} startsAt={slot.startsAt} />
          </ClientMessages>
          <p className="text-center">
            <TextLink href={pathname} className="inline-flex min-h-touch items-center">
              {t('chooseAnother')}
            </TextLink>
          </p>
        </Card>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t('moveTitle')} description={t('moveOnce')} back={back} />
      {isTaken ? <AnnouncedAlert tone="error">{t('taken')}</AnnouncedAlert> : null}
      <Card>
        <SlotChooser
          slug={practitioner.slug}
          serviceId={serviceId}
          page={firstValue(query.page)}
          timeZone={timeZone}
          pathname={pathname}
        />
      </Card>
    </div>
  );
}
