import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { ConfirmDelete } from '@/components/forms/confirm-delete';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Card, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { TextLink } from '@/components/ui/text-link';
import { MoodForm } from '@/features/tracking/components/mood-form';
import { MoodMonth } from '@/features/tracking/components/mood-month';
import { deleteMood } from '@/features/tracking/tracking-actions';
import { listMood, requireTracking } from '@/features/tracking/tracking-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { readNotice } from '@/lib/notice';
import { firstValue, type SearchParams } from '@/lib/search-params';
import { formatCalendarDate, monthFrom, parsePastDate } from '@/lib/time/calendar-date';

const PATHNAME = '/tracking/mood';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Mood');
  return { title: t('title') };
}

export default async function MoodPage({ searchParams }: { readonly searchParams: SearchParams }) {
  const { today } = await requireTracking(PATHNAME);
  const query = await searchParams;
  const date = parsePastDate(firstValue(query.date), today) ?? today;
  const month = monthFrom(firstValue(query.month) ?? date.slice(0, 7), today);
  const [firstDay = today, lastDay = today] = [month.days[0], month.days.at(-1)];
  const [entries, chosen] = await Promise.all([listMood(firstDay, lastDay), listMood(date, date)]);
  const entry = chosen[0];
  const notice = await readNotice(searchParams, ['moodSaved', 'deleted']);
  const locale = await getLocale();
  const t = await getTranslations('Mood');
  const longDate = formatCalendarDate(date, locale);
  return (
    <ClientMessages namespaces={['Mood']}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader title={t('title')} back={{ href: '/tracking', label: t('back') }} />
        {notice === null ? null : (
          // Named after the day, so that saving a second day is announced as well.
          <AnnouncedAlert tone="success" occasion={`${notice}-${date}`}>
            {t(notice)}
          </AnnouncedAlert>
        )}
        <Card aria-labelledby="checkin-title">
          <CardTitle id="checkin-title">{date === today ? t('today') : longDate}</CardTitle>
          {date === today ? (
            <p className="mt-1 text-muted-foreground">{longDate}</p>
          ) : (
            <p className="mt-1">
              <TextLink href={PATHNAME} className="inline-flex min-h-touch items-center">
                {t('backToToday')}
              </TextLink>
            </p>
          )}
          <div className="mt-5 space-y-5">
            {/* A new form for each day, and after a deletion: no slider keeps an old value. */}
            <MoodForm
              key={`${date}-${entry === undefined ? 'new' : 'saved'}`}
              date={date}
              entry={entry}
            />
            {entry === undefined ? null : (
              <ConfirmDelete
                action={deleteMood}
                fields={{ date }}
                trigger={t('delete')}
                title={t('deleteTitle')}
                consequence={t('deleteConsequence', { date: longDate })}
              />
            )}
          </div>
        </Card>
        <Card aria-labelledby="month-title" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-x-6">
            <CardTitle id="month-title">
              {formatCalendarDate(firstDay, locale, { month: 'long', year: 'numeric' })}
            </CardTitle>
            <nav aria-label={t('months')} className="flex gap-6">
              <TextLink
                href={{ pathname: PATHNAME, query: { month: month.previous } }}
                className="inline-flex min-h-touch items-center"
              >
                {t('previousMonth')}
              </TextLink>
              {month.next === null ? null : (
                <TextLink
                  href={{ pathname: PATHNAME, query: { month: month.next } }}
                  className="inline-flex min-h-touch items-center"
                >
                  {t('nextMonth')}
                </TextLink>
              )}
            </nav>
          </div>
          {entries.length === 0 ? (
            <p className="text-muted-foreground">{t('emptyMonth')}</p>
          ) : (
            <MoodMonth month={month} entries={entries} />
          )}
        </Card>
      </div>
    </ClientMessages>
  );
}
