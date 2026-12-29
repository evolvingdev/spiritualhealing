import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ConfirmDelete } from '@/components/forms/confirm-delete';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { PracticeForm } from '@/features/tracking/components/practice-form';
import { deletePractice } from '@/features/tracking/tracking-actions';
import { getPractice, requireTracking } from '@/features/tracking/tracking-queries';
import { ClientMessages } from '@/i18n/client-messages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Practices');
  return { title: t('editTitle') };
}

export default async function EditPracticePage({
  params,
}: {
  readonly params: Promise<{ readonly practiceId: string }>;
}) {
  const { practiceId } = await params;
  await requireTracking('/tracking/practices');
  const practice = await getPractice(practiceId);
  const t = await getTranslations('Practices');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('editTitle')}
        back={{ href: `/tracking/practices/${practice.id}`, label: t('backToPractice') }}
      />
      <Card>
        <ClientMessages namespaces={['Practices']}>
          <PracticeForm practice={practice} />
        </ClientMessages>
      </Card>
      <ConfirmDelete
        action={deletePractice}
        fields={{ practiceId: practice.id }}
        trigger={t('delete')}
        title={t('deleteTitle')}
        consequence={t('deleteConsequence')}
      />
    </div>
  );
}
