import type { JournalEntry } from '@spiritualhealing/shared';
import { PenLine } from 'lucide-react';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pager } from '@/components/ui/pager';
import { listJournal, requireTracking } from '@/features/tracking/tracking-queries';
import { Link } from '@/i18n/navigation';
import { readNotice } from '@/lib/notice';
import { firstValue, type SearchParams } from '@/lib/search-params';
import { formatCalendarDate } from '@/lib/time/calendar-date';

const PATHNAME = '/tracking/journal';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Journal');
  return { title: t('title') };
}

export default async function JournalPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireTracking(PATHNAME);
  const cursor = firstValue((await searchParams).cursor);
  const { items, nextCursor } = await listJournal(cursor);
  const notice = await readNotice(searchParams, ['deleted']);
  const locale = await getLocale();
  const t = await getTranslations('Journal');
  const writeButton = (
    <Button asChild>
      <Link href={`${PATHNAME}/new`}>
        <PenLine aria-hidden="true" className="size-4" />
        {t('write')}
      </Link>
    </Button>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('title')}
        description={t('pageDescription')}
        back={{ href: '/tracking', label: t('back') }}
      >
        {items.length === 0 ? null : writeButton}
      </PageHeader>
      {notice === null ? null : <AnnouncedAlert tone="success">{t(notice)}</AnnouncedAlert>}
      {items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')}>
          {writeButton}
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {items.map(({ id, date, entry }) => (
            <li key={id}>
              <article className="relative space-y-2 rounded-card bg-surface p-6 shadow-card hover:bg-muted">
                <h2 className="font-semibold">
                  <Link href={`${PATHNAME}/${id}`} className="after:absolute after:inset-0">
                    {formatCalendarDate(date, locale)}
                  </Link>
                </h2>
                <p className="text-sm text-muted-foreground">
                  {[t(entry.kind), ...(entry.mood === null ? [] : [entry.mood])].join(' · ')}
                </p>
                <p className="line-clamp-3 leading-7 break-words">{excerptOf(entry)}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
      <Pager pathname={PATHNAME} isFirstPage={cursor === undefined} nextCursor={nextCursor} />
    </div>
  );
}

function excerptOf(entry: JournalEntry['entry']): string {
  return entry.kind === 'free_text' ? entry.text : entry.items.join(' · ');
}
