import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LinkCard } from '@/components/ui/link-card';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';

const SECTIONS = ['practitioners', 'bookings', 'payouts'] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('AdminHome');
  return { title: t('title') };
}

export default async function AdminPage() {
  await requireRole('admin', '/admin');
  const t = await getTranslations('AdminHome');
  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('description')} />
      <ul className="grid gap-4 md:grid-cols-3">
        {SECTIONS.map((section) => (
          <li key={section}>
            <LinkCard
              href={`/admin/${section}`}
              title={t(section)}
              description={t(`${section}Description`)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
