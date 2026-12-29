import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { JournalForm } from '@/features/tracking/components/journal-form';
import { requireTracking } from '@/features/tracking/tracking-queries';
import { ClientMessages } from '@/i18n/client-messages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Journal');
  return { title: t('write') };
}

export default async function NewJournalEntryPage() {
  const { today } = await requireTracking('/tracking/journal/new');
  const t = await getTranslations('Journal');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('write')}
        back={{ href: '/tracking/journal', label: t('backToJournal') }}
      />
      <Card>
        <ClientMessages namespaces={['Journal']}>
          <JournalForm today={today} />
        </ClientMessages>
      </Card>
    </div>
  );
}
