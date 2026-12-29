'use client';

import { useId, useRef, type ReactNode } from 'react';
import { Button, type ButtonProps } from './button';

export interface ConfirmDialogProps {
  /** The button that opens the dialog. */
  readonly trigger: string;
  readonly triggerVariant?: ButtonProps['variant'];
  /** A fuller name for the button where several look alike. It begins with the visible text. */
  readonly triggerLabel?: string;
  readonly title: string;
  readonly dismissLabel: string;
  /** What will happen, and the form that makes it happen. */
  readonly children: ReactNode;
}

/**
 * Asks before something that cannot be undone. The browser's own modal dialog keeps the focus
 * inside, closes on Escape, and gives the focus back to the button that opened it.
 */
export function ConfirmDialog({
  trigger,
  triggerVariant = 'danger',
  triggerLabel,
  title,
  dismissLabel,
  children,
}: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <Button
        variant={triggerVariant}
        aria-label={triggerLabel}
        onClick={() => dialog.current?.showModal()}
      >
        {trigger}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-surface p-6 text-foreground shadow-card backdrop:bg-foreground/50"
      >
        <h2 id={titleId} className="text-xl font-semibold">
          {title}
        </h2>
        <div className="mt-3 space-y-5">{children}</div>
        <form method="dialog" className="mt-3">
          <Button type="submit" variant="secondary" width="full">
            {dismissLabel}
          </Button>
        </form>
      </dialog>
    </>
  );
}
