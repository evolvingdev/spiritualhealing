'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import type { ActionState } from '@/lib/forms/action-state';

/** Why an action failed. Problems with single fields are shown next to those fields. */
export function FormError({ state }: { readonly state: ActionState }) {
  const t = useTranslations('Errors');
  return state.status === 'error' ? (
    <AnnouncedAlert tone="error" occasion={state}>
      {t(state.error)}
    </AnnouncedAlert>
  ) : null;
}

export interface FormSuccessProps {
  readonly state: ActionState;
  readonly children: ReactNode;
}

/** Says that an action worked, while its form stays on the page. */
export function FormSuccess({ state, children }: FormSuccessProps) {
  return state.status === 'success' ? (
    <AnnouncedAlert tone="success" occasion={state}>
      {children}
    </AnnouncedAlert>
  ) : null;
}
