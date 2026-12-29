'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { useBrowserTimeZone } from '@/lib/time/browser-time-zone';
import {
  labelDay,
  labelSlots,
  type DayLabels,
  type DayTimes,
  type SlotContext,
  type SlotLabels,
} from '../slot-labels';

export interface SlotPickerProps {
  /** Free start times, as milliseconds: a month of them would otherwise be a lot of text. */
  readonly starts: readonly number[];
  readonly window: { readonly startsAt: number; readonly endsAt: number };
  readonly page: number;
  /** The viewer's saved zone. Without one, the device's zone is used once it is known. */
  readonly timeZone: string | null;
  /** The labels as the server wrote them, so the page is complete before any script has run. */
  readonly serverLabels: SlotLabels;
  /** The page a chosen time leads to, as `?start=`. */
  readonly pathname: string;
}

/** Choose a day, then a time. Everything is on the viewer's own clock. */
export function SlotPicker({
  starts,
  window,
  page,
  timeZone,
  serverLabels,
  pathname,
}: SlotPickerProps) {
  const t = useTranslations('Slots');
  const locale = useLocale();
  const browserTimeZone = useBrowserTimeZone();
  const viewerZone = timeZone ?? browserTimeZone ?? serverLabels.timeZone;
  const context = useMemo<SlotContext>(
    () => ({
      locale,
      timeZone: viewerZone,
      window: { startsAt: new Date(window.startsAt), endsAt: new Date(window.endsAt) },
      page,
    }),
    [locale, viewerZone, window.startsAt, window.endsAt, page],
  );
  const labels = useMemo(
    () => (viewerZone === serverLabels.timeZone ? serverLabels : labelSlots(starts, context)),
    [viewerZone, serverLabels, starts, context],
  );
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  const firstDate = labels.days[0]?.date;
  const date = labels.days.some((day) => day.date === chosenDate) ? chosenDate : null;
  const times = useMemo(
    () => (date === null || date === firstDate ? labels.firstDay : labelDay(date, starts, context)),
    [date, firstDate, labels.firstDay, starts, context],
  );
  if (firstDate === undefined || times === null) {
    return <p className="text-muted-foreground">{t('noneOnPage')}</p>;
  }
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{t('zone', { zone: labels.zoneName })}</p>
      <DayChoice days={labels.days} chosen={date ?? firstDate} onChoose={setChosenDate} />
      <Times day={times} pathname={pathname} />
    </div>
  );
}

interface DayChoiceProps {
  readonly days: readonly DayLabels[];
  readonly chosen: string;
  readonly onChoose: (date: string) => void;
}

function DayChoice({ days, chosen, onChoose }: DayChoiceProps) {
  const t = useTranslations('Slots');
  return (
    <fieldset>
      <legend className="text-lg font-semibold">{t('chooseDay')}</legend>
      <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
        {days.map(({ date, weekday, dayAndMonth }) => (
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
            <span className="text-xs">{weekday}</span>{' '}
            <span className="font-medium">{dayAndMonth}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Times({ day, pathname }: { readonly day: DayTimes; readonly pathname: string }) {
  const t = useTranslations('Slots');
  return (
    <section aria-labelledby="times-title">
      <h2 id="times-title" aria-live="polite" className="text-lg font-semibold">
        {t('timesOn', { date: day.title })}
      </h2>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
        {day.times.map(({ start, label }) => (
          <li key={start}>
            <Link
              href={{ pathname, query: { start } }}
              prefetch={false}
              className="flex min-h-touch items-center justify-center rounded-control border border-input bg-surface px-2 font-medium hover:border-brand-from hover:bg-muted"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
