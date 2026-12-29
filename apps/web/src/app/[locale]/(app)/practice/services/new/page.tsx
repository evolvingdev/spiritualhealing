import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';
import { ServiceForm } from '@/features/practice/components/service-form';
import { requirePracticeProfile } from '@/features/practice/practice-queries';
import { ClientMessages } from '@/i18n/client-messages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('PracticeServices');
  return { title: t('add') };
}

export default async function NewServicePage() {
  await requireRole('practitioner', '/practice/services/new');
  await requirePracticeProfile();
  const t = await getTranslations('PracticeServices');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('add')}
        back={{ href: '/practice/services', label: t('backToServices') }}
      />
      <Card>
        <ClientMessages namespaces={['PracticeServices']}>
          <ServiceForm />
        </ClientMessages>
      </Card>
    </div>
  );
}
