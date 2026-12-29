import { CircleCheck, CircleDashed } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Card, CardTitle } from '@/components/ui/card';
import { TextLink } from '@/components/ui/text-link';
import type { CalendarDateText } from '@/lib/time/calendar-date';
import { findMood, findPractices, findPracticeSummary } from '../tracking-queries';

/**
 * What is still open today. It says only whether something was done, never what was written, and
 * disappears if tracking cannot be reached: the home page must not fail with it.
 */
export async function TodaySection({ today }: { readonly today: CalendarDateText }) {
  const [mood, practices, summary] = await Promise.all([
    findMood(today, today),
    findPractices(),
    findPracticeSummary(),
  ]);
  if (!mood.ok || !practices.ok || !summary.ok) {
    return null;
  }
  const doneToday = new Set(
    summary.data
      .filter(({ lastPracticedOn }) => lastPracticedOn === today)
      .map(({ practiceId }) => practiceId),
  );
  const daily = practices.data.filter(
    ({ isActive, frequency }) => isActive && frequency === 'daily',
  );
  const t = await getTranslations('Dashboard');
  const tasks = [
    {
      href: '/tracking/mood',
      label: mood.data.length > 0 ? t('moodDone') : t('moodOpen'),
      isDone: mood.data.length > 0,
    },
    ...daily.map(({ id, name }) => ({
      href: `/tracking/practices/${id}`,
      label: name,
      isDone: doneToday.has(id),
    })),
  ];
  return (
    <Card aria-labelledby="today-title">
      <CardTitle id="today-title">{t('today')}</CardTitle>
      <ul className="mt-3 space-y-1">
        {tasks.map(({ href, label, isDone }) => {
          const Icon = isDone ? CircleCheck : CircleDashed;
          return (
            <li key={href} className="flex min-h-touch items-center gap-3">
              <Icon
                aria-hidden="true"
                className={`size-5 shrink-0 ${isDone ? 'text-success' : 'text-muted-foreground'}`}
              />
              <TextLink href={href} className="flex min-h-touch min-w-0 items-center break-words">
                {label}
              </TextLink>
              <span className="sr-only">{isDone ? t('done') : t('open')}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
