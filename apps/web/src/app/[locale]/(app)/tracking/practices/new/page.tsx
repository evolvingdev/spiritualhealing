import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { PracticeForm } from '@/features/tracking/components/practice-form';
import { requireTracking } from '@/features/tracking/tracking-queries';
import { ClientMessages } from '@/i18n/client-messages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Practices');
  return { title: t('add') };
}

export default async function NewPracticePage() {
  await requireTracking('/tracking/practices/new');
  const t = await getTranslations('Practices');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('add')}
        back={{ href: '/tracking/practices', label: t('backToPractices') }}
      />
      <Card>
        <ClientMessages namespaces={['Practices']}>
          <PracticeForm />
        </ClientMessages>
      </Card>
    </div>
  );
}
