'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { ActionState } from './action-state';

/**
 * For a form that adds one more of something and stays: empties it once that worked, so pressing
 * the button again does not add the same thing twice. Give the ref to the form.
 */
export function useResetOnSuccess(state: ActionState): RefObject<HTMLFormElement | null> {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === 'success') {
      form.current?.reset();
    }
  }, [state]);
  return form;
}
