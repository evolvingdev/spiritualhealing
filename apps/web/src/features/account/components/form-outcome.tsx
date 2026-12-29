'use client';

import { FormError } from '@/components/forms/form-message';
import type { ActionState } from '@/lib/forms/action-state';
import { ReauthenticationPrompt } from './reauthentication-prompt';

export interface FormOutcomeProps {
  readonly state: ActionState;
  /** Where to come back to after signing in again. */
  readonly returnTo: string;
}

/** What went wrong, or a way to sign in again when the API asks for a fresh sign-in first. */
export function FormOutcome({ state, returnTo }: FormOutcomeProps) {
  return state.status === 'error' && state.error === 'reauthentication_required' ? (
    <ReauthenticationPrompt returnTo={returnTo} />
  ) : (
    <FormError state={state} />
  );
}
