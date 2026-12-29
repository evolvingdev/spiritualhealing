import type { ReactNode } from 'react';
import { cn } from '@/lib/class-names';

const TONE_CLASSES = {
  neutral: 'border-border bg-muted text-foreground',
  positive: 'border-success-border bg-success-surface text-success',
  negative: 'border-danger-border bg-danger-surface text-danger',
  notice: 'border-info-border bg-info-surface text-foreground',
} as const;

export type BadgeTone = keyof typeof TONE_CLASSES;

/** A short status. Its words carry the meaning; the colour only supports them. */
export function Badge({
  tone,
  children,
}: {
  readonly tone: BadgeTone;
  readonly children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium',
        TONE_CLASSES[tone],
      )}
    >
      {children}
    </span>
  );
}
