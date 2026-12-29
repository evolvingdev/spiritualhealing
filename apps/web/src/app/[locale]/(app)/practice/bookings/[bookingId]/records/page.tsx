import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';
import { RecordForm } from '@/features/session-records/components/record-form';
import {
  getClientIntake,
  getSessionNotes,
} from '@/features/session-records/session-record-queries';
import { ClientMessages } from '@/i18n/client-messages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('SessionRecords');
  return { title: t('recordsTitle') };
}

/** Opening this page is recorded by the API, so nothing may open it but the practitioner. */
export default async function SessionRecordsPage({
  params,
}: {
  readonly params: Promise<{ readonly bookingId: string }>;
}) {
  const { bookingId } = await params;
  await requireRole('practitioner', `/practice/bookings/${bookingId}/records`);
  const [intake, notes, t] = await Promise.all([
    getClientIntake(bookingId),
    getSessionNotes(bookingId),
    getTranslations('SessionRecords'),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('recordsTitle')}
        description={t('recordsDescription')}
        back={{ href: `/practice/bookings/${bookingId}`, label: t('backToSession') }}
      />
      <Card aria-labelledby="intake-title">
        <CardTitle id="intake-title">{t('clientIntakeTitle')}</CardTitle>
        <p className="mt-3 leading-7 break-words whitespace-pre-line">
          {intake.content ?? t('clientIntakeEmpty')}
        </p>
      </Card>
      <Card aria-labelledby="notes-title">
        <CardTitle id="notes-title">{t('notesTitle')}</CardTitle>
        <CardDescription>{t('notesDescription')}</CardDescription>
        <div className="mt-5">
          <ClientMessages namespaces={['SessionRecords']}>
            <RecordForm kind="notes" bookingId={bookingId} content={notes.content} />
          </ClientMessages>
        </div>
      </Card>
    </div>
  );
}
