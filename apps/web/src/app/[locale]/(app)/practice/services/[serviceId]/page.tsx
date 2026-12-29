import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';
import { ServiceForm } from '@/features/practice/components/service-form';
import { listPracticeServices } from '@/features/practice/practice-queries';
import { ClientMessages } from '@/i18n/client-messages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('PracticeServices');
  return { title: t('editTitle') };
}

export default async function EditServicePage({
  params,
}: {
  readonly params: Promise<{ readonly serviceId: string }>;
}) {
  const { serviceId } = await params;
  await requireRole('practitioner', '/practice/services');
  // The list holds only this practitioner's services, so anyone else's ID is simply not in it.
  const service = (await listPracticeServices()).find(({ id }) => id === serviceId);
  if (service === undefined) {
    notFound();
  }
  const t = await getTranslations('PracticeServices');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('editTitle')}
        description={t('editDescription')}
        back={{ href: '/practice/services', label: t('backToServices') }}
      />
      <Card>
        <ClientMessages namespaces={['PracticeServices']}>
          <ServiceForm service={service} />
        </ClientMessages>
      </Card>
    </div>
  );
}
