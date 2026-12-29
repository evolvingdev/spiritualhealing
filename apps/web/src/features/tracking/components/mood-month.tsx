import type { MoodEntry } from '@spiritualhealing/shared';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { TextLink } from '@/components/ui/text-link';
import { formatCalendarDate, type Month } from '@/lib/time/calendar-date';
import { MonthChart } from './month-chart';

const MEASURES = [
  { name: 'mood', max: 10 },
  { name: 'energy', max: 10 },
  { name: 'stress', max: 10 },
  { name: 'sleepHours', max: 14 },
] as const;

export interface MoodMonthProps {
  readonly month: Month;
  readonly entries: readonly MoodEntry[];
}

/** Four small charts over the same days, then every value in a table. */
export function MoodMonth({ month, entries }: MoodMonthProps) {
  const t = useTranslations('Mood');
  const format = useFormatter();
  const locale = useLocale();
  const byDate = new Map(entries.map((entry) => [entry.date, entry]));
  const shortDate = (date: string) =>
    formatCalendarDate(date, locale, { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <div className="space-y-6">
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {MEASURES.map(({ name, max }) => {
          const values = entries.map((entry) => entry[name]);
          const average = format.number(
            values.reduce((sum, value) => sum + value, 0) / values.length,
            { maximumFractionDigits: 1 },
          );
          return (
            <MonthChart
              key={name}
              title={t(name)}
              summary={t('average', { value: average })}
              description={t('chartDescription', {
                measure: t(name),
                average,
                count: values.length,
              })}
              days={month.days.map((date) => ({
                date,
                label: shortDate(date),
                value: byDate.get(date)?.[name] ?? null,
              }))}
              max={max}
            />
          );
        })}
      </div>
      {/* Scrolls inside itself on a narrow phone, and can be reached and scrolled by keyboard. */}
      <div tabIndex={0} role="region" aria-label={t('allDays')} className="overflow-x-auto">
        <table className="w-full min-w-md text-start">
          <caption className="sr-only">{t('allDays')}</caption>
          <thead>
            <tr className="border-b border-border text-sm text-muted-foreground">
              <th scope="col" className="py-2 pe-3 text-start font-medium">
                {t('day')}
              </th>
              {MEASURES.map(({ name }) => (
                <th key={name} scope="col" className="px-2 py-2 text-end font-medium">
                  {t(name)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {entries.toReversed().map((entry) => (
              <tr key={entry.date}>
                <th scope="row" className="pe-3 text-start font-normal">
                  <TextLink
                    href={{
                      pathname: '/tracking/mood',
                      query: { month: month.name, date: entry.date },
                    }}
                    className="inline-flex min-h-touch items-center"
                  >
                    {shortDate(entry.date)}
                  </TextLink>
                </th>
                {MEASURES.map(({ name }) => (
                  <td key={name} className="px-2 text-end tabular-nums">
                    {format.number(entry[name])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
