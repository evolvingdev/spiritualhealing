'use client';

import type { JournalEntry } from '@spiritualhealing/shared';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useActionState, useId, useState } from 'react';
import { ActionForm } from '@/components/forms/action-form';
import { FormField } from '@/components/forms/form-field';
import { FormError } from '@/components/forms/form-message';
import { SubmitButton } from '@/components/forms/submit-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { FieldErrorKey } from '@/lib/forms/action-state';
import { IDLE, type ActionState } from '@/lib/forms/action-state';
import { saveJournalEntry } from '../tracking-actions';

type Kind = JournalEntry['entry']['kind'];

const KINDS: readonly Kind[] = ['free_text', 'gratitude'];
const FIRST_ITEMS = 3;
const MAX_ITEMS = 10;

export interface JournalFormProps {
  /** Today where this person lives. */
  readonly today: string;
  readonly entry?: JournalEntry;
}

/** Without an entry, the form begins a new one. */
export function JournalForm({ today, entry: saved }: JournalFormProps) {
  const t = useTranslations('Journal');
  const [state, action, isPending] = useActionState<ActionState<never>, FormData>(
    saveJournalEntry,
    IDLE,
  );
  const [kind, setKind] = useState<Kind>(saved?.entry.kind ?? 'free_text');
  const errors = state.status === 'error' ? state.fieldErrors : {};
  return (
    <ActionForm action={action} isPending={isPending} className="space-y-6" autoComplete="off">
      <FormError state={state} />
      {saved === undefined ? null : <input type="hidden" name="entryId" value={saved.id} />}
      <fieldset>
        <legend className="text-sm font-medium">{t('kind')}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {KINDS.map((option) => (
            <label
              key={option}
              className="flex min-h-touch cursor-pointer items-center gap-3 rounded-control border border-input px-4 py-2 hover:bg-muted has-checked:border-brand-from has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                name="kind"
                value={option}
                checked={option === kind}
                onChange={() => {
                  setKind(option);
                }}
                className="size-5 accent-brand-from"
              />
              {t(option)}
            </label>
          ))}
        </div>
      </fieldset>
      {/* Both stay on the page, so changing one's mind loses nothing that was written. */}
      <div hidden={kind !== 'free_text'}>
        <FormField label={t('text')} error={kind === 'free_text' ? errors.content : undefined}>
          <Textarea
            name="text"
            rows={12}
            maxLength={10_000}
            defaultValue={saved?.entry.kind === 'free_text' ? saved.entry.text : ''}
          />
        </FormField>
      </div>
      <div hidden={kind !== 'gratitude'}>
        <GratitudeItems
          saved={saved?.entry.kind === 'gratitude' ? saved.entry.items : []}
          error={kind === 'gratitude' ? errors.content : undefined}
        />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <FormField label={t('date')} error={errors.date}>
          <Input name="date" type="date" required max={today} defaultValue={saved?.date ?? today} />
        </FormField>
        <FormField label={t('mood')} hint={t('moodHint')}>
          <Input name="mood" maxLength={40} defaultValue={saved?.entry.mood ?? ''} />
        </FormField>
      </div>
      <FormField label={t('reflection')} hint={t('reflectionHint')}>
        <Textarea
          name="reflection"
          rows={3}
          maxLength={2000}
          defaultValue={saved?.entry.reflection ?? ''}
        />
      </FormField>
      <SubmitButton>{t('save')}</SubmitButton>
    </ActionForm>
  );
}

interface GratitudeItemsProps {
  readonly saved: readonly string[];
  readonly error: FieldErrorKey | undefined;
}

function GratitudeItems({ saved, error }: GratitudeItemsProps) {
  const t = useTranslations('Journal');
  const fieldErrors = useTranslations('FieldErrors');
  const [count, setCount] = useState(Math.max(FIRST_ITEMS, saved.length));
  const errorId = useId();
  return (
    <fieldset>
      <legend className="text-sm font-medium">{t('items')}</legend>
      <ol className="mt-2 space-y-3">
        {Array.from({ length: count }, (_, index) => (
          <li key={index}>
            <Input
              name="items"
              maxLength={300}
              aria-label={t('itemLabel', { number: index + 1 })}
              aria-invalid={error === undefined ? undefined : true}
              aria-describedby={error === undefined ? undefined : errorId}
              defaultValue={saved[index] ?? ''}
            />
          </li>
        ))}
      </ol>
      {error === undefined ? null : (
        <p id={errorId} className="mt-1 text-sm font-medium text-danger">
          {fieldErrors(error)}
        </p>
      )}
      {count >= MAX_ITEMS ? null : (
        <Button
          variant="ghost"
          className="mt-1 px-2 text-sm"
          onClick={() => {
            setCount(count + 1);
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          {t('addItem')}
        </Button>
      )}
    </fieldset>
  );
}
