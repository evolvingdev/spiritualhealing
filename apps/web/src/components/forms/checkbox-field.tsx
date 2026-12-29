'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { FieldErrorKey } from '@/lib/forms/action-state';

export interface CheckboxFieldProps {
  readonly name: string;
  readonly error: FieldErrorKey | undefined;
  /** What ticking the box confirms. */
  readonly children: ReactNode;
}

/** A box that must be ticked. It always starts empty. */
export function CheckboxField({ name, error, children }: CheckboxFieldProps) {
  const t = useTranslations('FieldErrors');
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div>
      <div className="flex min-h-touch items-start gap-3">
        <Checkbox
          id={id}
          name={name}
          required
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={error === undefined ? undefined : errorId}
        />
        <Label htmlFor={id} className="leading-6 font-normal">
          {children}
        </Label>
      </div>
      {error === undefined ? null : (
        <p id={errorId} className="ms-9 text-sm font-medium text-danger">
          {t(error)}
        </p>
      )}
    </div>
  );
}
