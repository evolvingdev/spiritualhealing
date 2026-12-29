'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { FieldErrorKey } from '@/lib/forms/action-state';

export interface CheckboxGroupProps {
  readonly name: string;
  readonly legend: string;
  readonly hint?: string | undefined;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly selected: readonly string[];
  readonly error?: FieldErrorKey | undefined;
}

/** Several choices under one question. Each ticked box sends its value under the same name. */
export function CheckboxGroup({
  name,
  legend,
  hint,
  options,
  selected,
  error,
}: CheckboxGroupProps) {
  const t = useTranslations('FieldErrors');
  const id = useId();
  const describedBy = [
    hint === undefined ? null : `${id}-hint`,
    error === undefined ? null : `${id}-error`,
  ]
    .filter((value) => value !== null)
    .join(' ');
  return (
    <fieldset aria-describedby={describedBy === '' ? undefined : describedBy}>
      <legend className="text-sm font-medium">{legend}</legend>
      {hint === undefined ? null : (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="mt-2 grid grid-cols-2 gap-x-4 sm:grid-cols-3">
        {options.map(({ value, label }) => (
          <div key={value} className="flex min-h-touch items-center gap-3">
            <Checkbox
              id={`${id}-${value}`}
              name={name}
              value={value}
              defaultChecked={selected.includes(value)}
              className="mt-0"
            />
            <Label htmlFor={`${id}-${value}`} className="flex-1 py-2 font-normal">
              {label}
            </Label>
          </div>
        ))}
      </div>
      {error === undefined ? null : (
        <p id={`${id}-error`} className="mt-1 text-sm font-medium text-danger">
          {t(error)}
        </p>
      )}
    </fieldset>
  );
}
