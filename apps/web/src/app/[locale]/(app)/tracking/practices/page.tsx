import type { Practice } from '@spiritualhealing/shared';
import { Flame, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import {
  findPractices,
  findPracticeSummary,
  requireTracking,
  type SummaryItem,
} from '@/features/tracking/tracking-queries';
import { Link } from '@/i18n/navigation';
import { unwrap } from '@/lib/api/unwrap';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Practices');
  return { title: t('title') };
}

export default async function PracticesPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireTracking('/tracking/practices');
  const [practices, summary] = await Promise.all([findPractices(), findPracticeSummary()]);
  const items = unwrap(practices);
  const summaries = new Map(unwrap(summary).map((item) => [item.practiceId, item]));
  const notice = await readNotice(searchParams, ['practiceSaved', 'deleted']);
  const t = await getTranslations('Practices');
  const addButton = (
    <Button asChild>
      <Link href="/tracking/practices/new">
        <Plus aria-hidden="true" className="size-4" />
        {t('add')}
      </Link>
    </Button>
  );
  // Those still practised come first; the order within each group is the API's.
  const ordered = [
    ...items.filter(({ isActive }) => isActive),
    ...items.filter(({ isActive }) => !isActive),
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('pageDescription')}
        back={{ href: '/tracking', label: t('back') }}
      >
        {items.length === 0 ? null : addButton}
      </PageHeader>
      {notice === null ? null : <AnnouncedAlert tone="success">{t(notice)}</AnnouncedAlert>}
      {items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')}>
          {addButton}
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {ordered.map((practice) => (
            <li key={practice.id} className="min-w-0">
              <PracticeCard practice={practice} summary={summaries.get(practice.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface PracticeCardProps {
  readonly practice: Practice;
  readonly summary: SummaryItem | undefined;
}

async function PracticeCard({ practice, summary }: PracticeCardProps) {
  const t = await getTranslations('Practices');
  const streak = summary?.currentStreak ?? 0;
  return (
    <article className="relative h-full space-y-3 rounded-card bg-surface p-6 shadow-card hover:bg-muted">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="min-w-0 text-lg font-semibold break-words">
          <Link
            href={`/tracking/practices/${practice.id}`}
            className="after:absolute after:inset-0"
          >
            {practice.name}
          </Link>
        </h2>
        {practice.isActive ? null : <Badge tone="neutral">{t('paused')}</Badge>}
      </div>
      <p className="text-muted-foreground">
        {t('cardSummary', {
          type: t(`type_${practice.type}`),
          frequency: t(practice.frequency),
          minutes: practice.targetMinutes,
        })}
      </p>
      <p className="flex items-center gap-2 font-medium">
        <Flame aria-hidden="true" className="size-4 text-link" />
        {t(practice.frequency === 'daily' ? 'streakDays' : 'streakWeeks', { count: streak })}
      </p>
    </article>
  );
}
