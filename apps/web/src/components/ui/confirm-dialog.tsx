'use client';

import { useId, useRef, type ReactNode } from 'react';
import { Button, type ButtonProps } from './button';

export interface ConfirmDialogProps {
  /** The button that opens the dialog. */
  readonly trigger: string;
  readonly triggerVariant?: ButtonProps['variant'];
  /** A fuller name for the button where several look alike. It begins with the visible text. */
  readonly triggerLabel?: string | undefined;
  readonly title: string;
  /** What will happen. Read out together with the title. */
  readonly consequence: string;
  readonly dismissLabel: string;
  /** The form that makes it happen. */
  readonly children: ReactNode;
}

/**
 * Asks before something that cannot be undone. The browser's own modal dialog keeps the focus
 * inside, closes on Escape, and gives the focus back to the button that opened it. It opens on
 * the harmless button, so pressing Enter twice changes nothing.
 */
export function ConfirmDialog({
  trigger,
  triggerVariant = 'danger',
  triggerLabel,
  title,
  consequence,
  dismissLabel,
  children,
}: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dismiss = useRef<HTMLButtonElement>(null);
  const id = useId();
  return (
    <>
      <Button
        variant={triggerVariant}
        aria-label={triggerLabel}
        onClick={() => {
          dialog.current?.showModal();
          dismiss.current?.focus();
        }}
      >
        {trigger}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-consequence`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-surface p-6 text-foreground shadow-card backdrop:bg-foreground/50"
      >
        <h2 id={`${id}-title`} className="text-xl font-semibold">
          {title}
        </h2>
        <p id={`${id}-consequence`} className="mt-3">
          {consequence}
        </p>
        <div className="mt-5 space-y-5">{children}</div>
        <form method="dialog" className="mt-3">
          <Button ref={dismiss} type="submit" variant="secondary" width="full">
            {dismissLabel}
          </Button>
        </form>
      </dialog>
    </>
  );
}
