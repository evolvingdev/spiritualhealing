import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { JournalForm } from '@/features/tracking/components/journal-form';
import { getJournalEntry, requireTracking } from '@/features/tracking/tracking-queries';
import { ClientMessages } from '@/i18n/client-messages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Journal');
  return { title: t('editTitle') };
}

export default async function EditJournalEntryPage({
  params,
}: {
  readonly params: Promise<{ readonly entryId: string }>;
}) {
  const { entryId } = await params;
  const { today } = await requireTracking('/tracking/journal');
  const entry = await getJournalEntry(entryId);
  const t = await getTranslations('Journal');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('editTitle')}
        back={{ href: `/tracking/journal/${entry.id}`, label: t('backToEntry') }}
      />
      <Card>
        <ClientMessages namespaces={['Journal']}>
          <JournalForm today={today} entry={entry} />
        </ClientMessages>
      </Card>
    </div>
  );
}
