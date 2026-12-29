import { practitionerSlugSchema } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pager } from '@/components/ui/pager';
import { PractitionerCard } from '@/features/directory/components';
import { listPractitioners } from '@/features/directory/directory-queries';
import { unwrap } from '@/lib/api/unwrap';
import { firstValue, type SearchParams } from '@/lib/search-params';
import { publicPageMetadata } from '@/lib/seo/public-page';

const PATHNAME = '/practitioners';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Directory');
  return publicPageMetadata({
    locale: await getLocale(),
    href: PATHNAME,
    title: t('title'),
    description: t('metaDescription'),
  });
}

export default async function PractitionersPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  const cursor = practitionerSlugSchema.safeParse(firstValue((await searchParams).cursor)).data;
  const { items, nextCursor } = unwrap(await listPractitioners({ cursor }));
  const t = await getTranslations('Directory');
  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('description')} />
      {items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map((practitioner) => (
            <li key={practitioner.slug} className="min-w-0">
              <PractitionerCard practitioner={practitioner} />
            </li>
          ))}
        </ul>
      )}
      <Pager pathname={PATHNAME} isFirstPage={cursor === undefined} nextCursor={nextCursor} />
    </div>
  );
}
