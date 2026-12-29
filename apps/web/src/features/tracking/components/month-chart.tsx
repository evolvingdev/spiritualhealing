'use client';

import { useState } from 'react';
import { cn } from '@/lib/class-names';

export interface ChartDay {
  readonly date: string;
  /** "Tue 5 Jan", written on the server so that both sides agree. */
  readonly label: string;
  /** Null when nothing was recorded: a gap, never a zero. */
  readonly value: number | null;
}

export interface MonthChartProps {
  readonly title: string;
  /** Shown while no day is pointed at, such as "Average 6.4". */
  readonly summary: string;
  /** The whole chart in one sentence, for people who cannot see it. The table has every value. */
  readonly description: string;
  readonly days: readonly ChartDay[];
  readonly max: number;
}

const PERCENT = 100;
/** Every seventh day is named under the chart, beginning with the first. */
const DAYS_PER_TICK = 7;

/** One measure over one month: a column for each day. Pointing at or tapping a day names it. */
export function MonthChart({ title, summary, description, days, max }: MonthChartProps) {
  const [active, setActive] = useState<ChartDay | null>(null);
  const readout = active === null || active.value === null ? null : active;
  return (
    <figure className="min-w-0">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{title}</span>
        <span aria-hidden="true" className="text-sm text-muted-foreground">
          {readout === null ? (
            summary
          ) : (
            <>
              <strong className="font-semibold text-foreground">{readout.value}</strong>{' '}
              {readout.label}
            </>
          )}
        </span>
      </figcaption>
      <div role="img" aria-label={description} className="mt-2 flex gap-2">
        <div
          aria-hidden="true"
          className="flex h-24 flex-col justify-between text-end text-xs leading-none text-muted-foreground tabular-nums"
        >
          <span>{max}</span>
          <span>0</span>
        </div>
        <div aria-hidden="true" className="min-w-0 flex-1">
          <div
            className="flex h-24 border-t border-b border-border"
            onPointerLeave={({ pointerType }) => {
              // Lifting a finger also "leaves"; the day it tapped should stay named.
              if (pointerType !== 'touch') {
                setActive(null);
              }
            }}
          >
            {days.map((day) => (
              // The whole column answers, not only the bar: on a phone a bar is a few pixels wide.
              <div
                key={day.date}
                className="flex min-w-0 flex-1 items-end justify-center px-px"
                onPointerEnter={() => {
                  setActive(day);
                }}
                onPointerDown={() => {
                  setActive(day);
                }}
              >
                {day.value === null ? null : (
                  <div
                    className={cn(
                      'w-full max-w-6 rounded-t bg-brand-from',
                      readout !== null && readout.date !== day.date && 'opacity-40',
                    )}
                    style={{ height: `${String((Math.min(day.value, max) / max) * PERCENT)}%` }}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="mt-1 flex text-xs text-muted-foreground tabular-nums">
            {days.map((day, index) => (
              <span key={day.date} className="w-0 flex-1 overflow-visible text-center">
                {index % DAYS_PER_TICK === 0 ? index + 1 : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
