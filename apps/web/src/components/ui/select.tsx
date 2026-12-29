import type { ComponentProps } from 'react';
import { cn } from '@/lib/class-names';

/** The browser's own select: on phones it opens the familiar, accessible system picker. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'min-h-touch w-full rounded-control border border-input bg-surface px-3 text-base text-foreground aria-invalid:border-danger',
        className,
      )}
      {...props}
    />
  );
}
