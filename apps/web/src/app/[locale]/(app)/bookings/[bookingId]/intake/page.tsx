import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Card, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';
import { getOwnBooking } from '@/features/bookings/booking-queries';
import { isIntakeOpen } from '@/features/bookings/intake-window';
import { ConsentForm } from '@/features/consents/components/consent-form';
import { hasConsent } from '@/features/consents/consent-queries';
import { RecordForm } from '@/features/session-records/components/record-form';
import { getOwnIntake } from '@/features/session-records/session-record-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('SessionRecords');
  return { title: t('intakeTitle') };
}

export default async function IntakePage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly bookingId: string }>;
  readonly searchParams: SearchParams;
}) {
  const { bookingId } = await params;
  await requireRole('client', `/bookings/${bookingId}/intake`);
  const booking = await getOwnBooking(bookingId);
  const isAllowed = await hasConsent('session_records');
  const notice = await readNotice(searchParams, ['consentGiven']);
  const t = await getTranslations();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={t('SessionRecords.intakeTitle')}
        description={t('SessionRecords.intakeDescription')}
        back={{ href: `/bookings/${booking.id}`, label: t('Booking.backToBooking') }}
      />
      {notice !== null && isAllowed ? (
        <AnnouncedAlert tone="success">{t('Consent.given')}</AnnouncedAlert>
      ) : null}
      {isAllowed ? (
        <Card>
          <Intake bookingId={booking.id} isOpen={isIntakeOpen(booking)} />
        </Card>
      ) : (
        <Card aria-labelledby="consent-title" className="space-y-5">
          <CardTitle id="consent-title">{t('Consent.session_records_title')}</CardTitle>
          <ClientMessages namespaces={['Consent']}>
            <ConsentForm purpose="session_records" returnTo={`/bookings/${booking.id}/intake`} />
          </ClientMessages>
        </Card>
      )}
    </div>
  );
}

interface IntakeProps {
  readonly bookingId: string;
  readonly isOpen: boolean;
}

async function Intake({ bookingId, isOpen }: IntakeProps) {
  const { content } = await getOwnIntake(bookingId);
  if (isOpen) {
    return (
      <ClientMessages namespaces={['SessionRecords']}>
        <RecordForm kind="intake" bookingId={bookingId} content={content} />
      </ClientMessages>
    );
  }
  const t = await getTranslations('SessionRecords');
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">{t('intakeClosed')}</p>
      <p className="leading-7 break-words whitespace-pre-line">{content ?? t('intakeEmpty')}</p>
    </div>
  );
}
