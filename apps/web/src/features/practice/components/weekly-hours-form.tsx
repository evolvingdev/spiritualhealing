'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useActionState, useId, useRef, useState, type ReactNode } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormError, FormSuccess } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { saveWeeklyHours } from '../availability-actions';
import {
  copyMondayToWorkingDays,
  findProblemDays,
  toDraft,
  toWeeklyHours,
  WEEKDAYS,
  type Period,
  type Weekday,
  type WeeklyHoursEntry,
} from '../weekly-hours';

const DEFAULT_PERIOD = { start: '10:00', end: '13:00' };
/** Two times and a button share a phone's width, so the clock icon is left out there. */
const TIME_INPUT_CLASSES =
  'min-w-0 max-w-36 flex-1 px-2 sm:px-3 max-sm:[&::-webkit-calendar-picker-indicator]:hidden';

/** The practitioner's usual week. Rows are edited here and saved together. */
export function WeeklyHoursForm({ hours }: { readonly hours: readonly WeeklyHoursEntry[] }) {
  const t = useTranslations('PracticeAvailability');
  const [draft, setDraft] = useState(() => toDraft(hours, (index) => `saved-${String(index)}`));
  const [state, action, isPending] = useActionState<ActionState<'hoursSaved'>, FormData>(
    saveWeeklyHours,
    IDLE,
  );
  // Once saving was refused, the days at fault are marked until they are put right.
  const problems =
    state.status === 'error' && state.error === 'invalid_hours' ? findProblemDays(draft) : [];
  const setDay = (weekday: Weekday, periods: readonly Period[]) => {
    setDraft((current) => ({ ...current, [weekday]: periods }));
  };
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-5">
      <FormError state={state} />
      <FormSuccess state={state}>{t('hoursSaved')}</FormSuccess>
      <input type="hidden" name="weeklyHours" value={JSON.stringify(toWeeklyHours(draft))} />
      <div className="divide-y divide-border">
        {WEEKDAYS.map((weekday) => (
          <Day
            key={weekday}
            name={t(`weekday${weekday}`)}
            periods={draft[weekday]}
            hasProblem={problems.includes(weekday)}
            onChange={(periods) => {
              setDay(weekday, periods);
            }}
          >
            {weekday === 1 && draft[1].length > 0 ? (
              <Button
                variant="ghost"
                className="px-2 text-sm"
                onClick={() => {
                  setDraft((current) =>
                    copyMondayToWorkingDays(current, () => crypto.randomUUID()),
                  );
                }}
              >
                {t('copyMonday')}
              </Button>
            ) : null}
          </Day>
        ))}
      </div>
      <SubmitButton>{t('saveHours')}</SubmitButton>
    </ActionForm>
  );
}

interface DayProps {
  readonly name: string;
  readonly periods: readonly Period[];
  readonly hasProblem: boolean;
  readonly onChange: (periods: readonly Period[]) => void;
  readonly children: ReactNode;
}

function Day({ name, periods, hasProblem, onChange, children }: DayProps) {
  const t = useTranslations('PracticeAvailability');
  const nameId = useId();
  const problemId = `${nameId}-problem`;
  const addButton = useRef<HTMLButtonElement>(null);
  const inputProps = {
    type: 'time',
    required: true,
    'aria-invalid': hasProblem ? true : undefined,
    'aria-describedby': hasProblem ? problemId : undefined,
    className: TIME_INPUT_CLASSES,
  } as const;
  const update = (key: string, change: Partial<Period>) => {
    onChange(periods.map((period) => (period.key === key ? { ...period, ...change } : period)));
  };
  return (
    <div
      role="group"
      aria-labelledby={nameId}
      className="grid gap-x-3 py-4 sm:grid-cols-[8rem_1fr]"
    >
      <h3 id={nameId} className="flex min-h-touch items-center self-start font-medium">
        {name}
      </h3>
      <div className="space-y-3">
        {periods.length === 0 ? (
          <p className="flex min-h-touch items-center text-muted-foreground">{t('dayOff')}</p>
        ) : null}
        {periods.map((period, index) => {
          const position = { day: name, number: index + 1 };
          return (
            <div key={period.key} className="flex items-center gap-2">
              <Input
                {...inputProps}
                aria-label={t('startLabel', position)}
                value={period.start}
                onChange={(event) => {
                  update(period.key, { start: event.target.value });
                }}
              />
              <span aria-hidden="true">–</span>
              <Input
                {...inputProps}
                aria-label={t('endLabel', position)}
                value={period.end}
                onChange={(event) => {
                  update(period.key, { end: event.target.value });
                }}
              />
              <Button
                variant="ghost"
                aria-label={t('removePeriod', position)}
                className="shrink-0 px-3"
                onClick={() => {
                  onChange(periods.filter(({ key }) => key !== period.key));
                  // This button is about to disappear; go to the one that adds hours back.
                  addButton.current?.focus();
                }}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </Button>
            </div>
          );
        })}
        {hasProblem ? (
          <p id={problemId} className="text-sm font-medium text-danger">
            {t('dayProblem')}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            ref={addButton}
            variant="ghost"
            className="px-2 text-sm"
            aria-label={t('addPeriodLabel', { day: name })}
            onClick={() => {
              onChange([...periods, { key: crypto.randomUUID(), ...DEFAULT_PERIOD }]);
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t('addPeriod')}
          </Button>
          {children}
        </div>
      </div>
    </div>
  );
}
