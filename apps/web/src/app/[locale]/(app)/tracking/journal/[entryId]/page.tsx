import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { ConfirmDelete } from '@/components/forms/confirm-delete';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { deleteJournalEntry } from '@/features/tracking/tracking-actions';
import { getJournalEntry, requireTracking } from '@/features/tracking/tracking-queries';
import { Link } from '@/i18n/navigation';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';
import { formatCalendarDate } from '@/lib/time/calendar-date';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Journal');
  return { title: t('entryTitle') };
}

export default async function JournalEntryPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ readonly entryId: string }>;
  readonly searchParams: SearchParams;
}) {
  const { entryId } = await params;
  await requireTracking('/tracking/journal');
  const { id, date, entry } = await getJournalEntry(entryId);
  const notice = await readNotice(searchParams, ['entrySaved']);
  const t = await getTranslations('Journal');
  const longDate = formatCalendarDate(date, await getLocale());
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={longDate}
        description={[t(entry.kind), ...(entry.mood === null ? [] : [entry.mood])].join(' · ')}
        back={{ href: '/tracking/journal', label: t('backToJournal') }}
      />
      {notice === null ? null : <AnnouncedAlert tone="success">{t(notice)}</AnnouncedAlert>}
      <Card className="space-y-6">
        {entry.kind === 'free_text' ? (
          <p className="text-lg leading-8 break-words whitespace-pre-line">{entry.text}</p>
        ) : (
          <ol className="list-decimal space-y-2 ps-6 text-lg leading-8 break-words">
            {entry.items.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ol>
        )}
        {entry.reflection === null ? null : (
          <div className="border-t border-border pt-5">
            <h2 className="text-sm font-medium text-muted-foreground">{t('reflection')}</h2>
            <p className="mt-1 leading-7 break-words whitespace-pre-line">{entry.reflection}</p>
          </div>
        )}
      </Card>
      <div className="flex flex-wrap items-start gap-3">
        <Button asChild variant="secondary">
          <Link href={`/tracking/journal/${id}/edit`}>{t('edit')}</Link>
        </Button>
        <ConfirmDelete
          action={deleteJournalEntry}
          fields={{ entryId: id }}
          trigger={t('delete')}
          title={t('deleteTitle')}
          consequence={t('deleteConsequence', { date: longDate })}
        />
      </div>
    </div>
  );
}
