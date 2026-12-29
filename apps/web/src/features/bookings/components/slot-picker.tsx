'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';
import { useBrowserTimeZone } from '@/lib/time/browser-time-zone';
import { nameTimeZone } from '@/lib/time/session-time';
import { groupByDay, type FreeDay } from '../free-days';

export interface SlotPickerProps {
  /** Free start times, as milliseconds: a month of them would otherwise be a lot of text. */
  readonly starts: readonly number[];
  readonly window: { readonly startsAt: number; readonly endsAt: number };
  readonly page: number;
  /** The viewer's saved zone. Without one, the device's zone is used. */
  readonly timeZone: string | null;
  /** The page a chosen time leads to, as `?start=`. */
  readonly pathname: string;
}

/** Choose a day, then a time. Everything is on the viewer's own clock. */
export function SlotPicker({ starts, window, page, timeZone, pathname }: SlotPickerProps) {
  const t = useTranslations('Slots');
  const locale = useLocale();
  const browserTimeZone = useBrowserTimeZone();
  const viewerZone = timeZone ?? browserTimeZone ?? 'UTC';
  const days = useMemo(
    () =>
      groupByDay(
        starts.map((start) => new Date(start)),
        viewerZone,
        {
          window: { startsAt: new Date(window.startsAt), endsAt: new Date(window.endsAt) },
          page,
        },
      ),
    [starts, viewerZone, window.startsAt, window.endsAt, page],
  );
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  if (browserTimeZone === null) {
    // Written only in the browser: the server knows neither a visitor's zone nor how this
    // browser words its dates, and the two must match exactly.
    return <Loading />;
  }
  const day = days.find(({ date }) => date === chosenDate) ?? days[0];
  if (day === undefined) {
    return <p className="text-muted-foreground">{t('noneOnPage')}</p>;
  }
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        {t('zone', {
          zone: nameTimeZone(day.starts[0] ?? new Date(), { locale, timeZone: viewerZone }),
        })}
      </p>
      <DayChoice
        days={days}
        chosen={day.date}
        onChoose={setChosenDate}
        locale={locale}
        timeZone={viewerZone}
      />
      <Times day={day} locale={locale} timeZone={viewerZone} pathname={pathname} />
    </div>
  );
}

function Loading() {
  const t = useTranslations('Common');
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton className="h-6 w-64 max-w-full" />
      {/* About as tall as a month of days and one day's times, so the page does not jump. */}
      <Skeleton className="h-160 sm:h-96" />
    </div>
  );
}

interface DayChoiceProps {
  readonly days: readonly FreeDay[];
  readonly chosen: string;
  readonly onChoose: (date: string) => void;
  readonly locale: string;
  readonly timeZone: string;
}

function DayChoice({ days, chosen, onChoose, locale, timeZone }: DayChoiceProps) {
  const t = useTranslations('Slots');
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone });
  const dayAndMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone });
  return (
    <fieldset>
      <legend className="text-lg font-semibold">{t('chooseDay')}</legend>
      <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
        {days.map(({ date, starts: [first] }) =>
          first === undefined ? null : (
            <label
              key={date}
              className="flex min-h-touch cursor-pointer flex-col items-center justify-center rounded-control border border-input bg-surface px-1 py-2 text-center hover:bg-muted has-checked:border-brand-from has-checked:bg-brand-from has-checked:text-brand-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                name="day"
                value={date}
                checked={date === chosen}
                onChange={() => {
                  onChoose(date);
                }}
                className="sr-only"
              />
              <span className="text-xs">{weekday.format(first)}</span>{' '}
              <span className="font-medium">{dayAndMonth.format(first)}</span>
            </label>
          ),
        )}
      </div>
    </fieldset>
  );
}

interface TimesProps {
  readonly day: FreeDay;
  readonly locale: string;
  readonly timeZone: string;
  readonly pathname: string;
}

function Times({ day, locale, timeZone, pathname }: TimesProps) {
  const t = useTranslations('Slots');
  const fullDate = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  });
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone });
  const [first] = day.starts;
  return (
    <section aria-labelledby="times-title">
      <h2 id="times-title" aria-live="polite" className="text-lg font-semibold">
        {t('timesOn', { date: first === undefined ? '' : fullDate.format(first) })}
      </h2>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
        {day.starts.map((start) => (
          <li key={start.getTime()}>
            <Link
              href={{ pathname, query: { start: start.toISOString() } }}
              prefetch={false}
              className="flex min-h-touch items-center justify-center rounded-control border border-input bg-surface px-2 font-medium hover:border-brand-from hover:bg-muted"
            >
              {time.format(start)}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
