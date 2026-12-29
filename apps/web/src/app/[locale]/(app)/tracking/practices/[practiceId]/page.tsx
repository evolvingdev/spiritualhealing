import type { Practice, PracticeLog } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { ConfirmDelete } from '@/components/forms/confirm-delete';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Pager } from '@/components/ui/pager';
import { PracticeLogForm } from '@/features/tracking/components/practice-log-form';
import { deletePracticeLog } from '@/features/tracking/tracking-actions';
import {
  findPracticeSummary,
  getPractice,
  listPracticeLogs,
  requireTracking,
} from '@/features/tracking/tracking-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { unwrap } from '@/lib/api/unwrap';
import { readNotice } from '@/lib/notice';
import { firstValue, type SearchParams } from '@/lib/search-params';
import { formatCalendarDate } from '@/lib/time/calendar-date';

interface PracticePageProps {
  readonly params: Promise<{ readonly practiceId: string }>;
  readonly searchParams: SearchParams;
}

/** The practice's own name stays out of the title: it would show in the browser's history. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Practices');
  return { title: t('detailTitle') };
}

export default async function PracticePage({ params, searchParams }: PracticePageProps) {
  const { practiceId } = await params;
  const { today } = await requireTracking('/tracking/practices');
  const practice = await getPractice(practiceId);
  const cursor = firstValue((await searchParams).cursor);
  const [summary, logs] = await Promise.all([
    findPracticeSummary(),
    listPracticeLogs(practice.id, cursor),
  ]);
  const totals = unwrap(summary).find((item) => item.practiceId === practice.id);
  const notice = await readNotice(searchParams, ['practiceSaved', 'deleted']);
  const t = await getTranslations('Practices');
  const pathname = `/tracking/practices/${practice.id}`;
  const streakLabel = practice.frequency === 'daily' ? 'streakDays' : 'streakWeeks';
  return (
    <ClientMessages namespaces={['Practices']}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title={practice.name}
          description={practice.description ?? undefined}
          back={{ href: '/tracking/practices', label: t('backToPractices') }}
        >
          <Button asChild variant="secondary">
            <Link href={`${pathname}/edit`}>{t('edit')}</Link>
          </Button>
        </PageHeader>
        {notice === null ? null : <AnnouncedAlert tone="success">{t(notice)}</AnnouncedAlert>}
        {totals === undefined ? null : (
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Figure name={t('currentStreak')}>
              {t(streakLabel, { count: totals.currentStreak })}
            </Figure>
            <Figure name={t('longestStreak')}>
              {t(streakLabel, { count: totals.longestStreak })}
            </Figure>
            <Figure name={t('totalSessions')}>{totals.totalSessions}</Figure>
            <Figure name={t('totalTime')}>{t('minutes', { count: totals.totalMinutes })}</Figure>
          </dl>
        )}
        {practice.isActive ? (
          <Card aria-labelledby="log-title">
            <CardTitle id="log-title">{t('logTitle')}</CardTitle>
            <div className="mt-4">
              <PracticeLogForm practice={practice} today={today} />
            </div>
          </Card>
        ) : null}
        <section aria-labelledby="logs-title" className="space-y-4">
          <h2 id="logs-title" className="text-xl font-semibold">
            {t('logsTitle')}
          </h2>
          {logs.items.length === 0 ? (
            <p className="text-muted-foreground">{t('noLogs')}</p>
          ) : (
            <ul className="space-y-4">
              {logs.items.map((log) => (
                <li key={log.id}>
                  <LogCard log={log} practice={practice} />
                </li>
              ))}
            </ul>
          )}
          <Pager
            pathname={pathname}
            isFirstPage={cursor === undefined}
            nextCursor={logs.nextCursor}
          />
        </section>
      </div>
    </ClientMessages>
  );
}

function Figure({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <div className="rounded-card bg-surface p-4 shadow-card">
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="mt-1 text-lg font-semibold">{children}</dd>
    </div>
  );
}

async function LogCard({
  log,
  practice,
}: {
  readonly log: PracticeLog;
  readonly practice: Practice;
}) {
  const t = await getTranslations('Practices');
  const date = formatCalendarDate(log.date, await getLocale());
  const scores = (['clarity', 'peace', 'gratitude'] as const).flatMap((score) => {
    const value = log[score];
    return value === null ? [] : [t('scoreOutOfTen', { name: t(score), value })];
  });
  const facts = [
    t('minutes', { count: log.durationMinutes }),
    ...(log.mood === null ? [] : [t(`mood_${log.mood}`)]),
    ...scores,
  ];
  return (
    <article className="space-y-3 rounded-card bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{date}</h3>
          <p className="mt-1 text-muted-foreground">{facts.join(' · ')}</p>
        </div>
        <ConfirmDelete
          action={deletePracticeLog}
          fields={{ practiceId: practice.id, logId: log.id }}
          trigger={t('deleteLog')}
          triggerLabel={t('deleteLogLabel', { date })}
          title={t('deleteLogTitle')}
          consequence={t('deleteLogConsequence', { date })}
        />
      </div>
      {(['insights', 'challenges', 'notes'] as const).map((text) =>
        log[text] === null ? null : (
          <div key={text}>
            <h4 className="text-sm font-medium text-muted-foreground">{t(text)}</h4>
            <p className="leading-7 break-words whitespace-pre-line">{log[text]}</p>
          </div>
        ),
      )}
    </article>
  );
}
