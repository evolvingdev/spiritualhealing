'use client';

import { useEffect, useRef } from 'react';
import { Alert, type AlertProps } from './alert';

export interface AnnouncedAlertProps extends Omit<AlertProps, 'ref'> {
  /** Takes the focus again whenever this changes, such as the state of a form saved twice. */
  readonly occasion?: unknown;
}

/**
 * The outcome of something the person just did. It takes the focus: a screen reader announces text
 * that appears together with its container only sometimes, and the button that was pressed may be
 * gone, which would leave the keyboard at the top of the page.
 */
export function AnnouncedAlert({ occasion, ...props }: AnnouncedAlertProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [occasion]);
  return <Alert ref={ref} {...props} />;
}
