'use client';

import {
  createContext,
  startTransition,
  useContext,
  type ComponentProps,
  type SubmitEvent,
} from 'react';

const PendingContext = createContext(false);

/** True while the surrounding `ActionForm` is being sent. */
export function useIsFormPending(): boolean {
  return useContext(PendingContext);
}

export interface ActionFormProps extends Omit<ComponentProps<'form'>, 'action' | 'onSubmit'> {
  /** The dispatch function of `useActionState`. */
  readonly action: (formData: FormData) => void;
  /** The third value of `useActionState`. */
  readonly isPending: boolean;
}

/**
 * A form that keeps what was typed when the action fails. React empties a `<form action>` once
 * its action has run, whatever the outcome; losing a profile or a journal entry to a dropped
 * connection is not acceptable, and echoing private text back from the server is not needed.
 */
export function ActionForm({ action, isPending, children, ...props }: ActionFormProps) {
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    if (event.target !== event.currentTarget) {
      return; // Another form's event, passing through.
    }
    event.preventDefault();
    const formData = new FormData(event.currentTarget, event.nativeEvent.submitter);
    if (!isPending) {
      startTransition(() => {
        action(formData);
      });
    }
  };
  return (
    <form action={action} onSubmit={submit} noValidate {...props}>
      <PendingContext value={isPending}>{children}</PendingContext>
    </form>
  );
}
