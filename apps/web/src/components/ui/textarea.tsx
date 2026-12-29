import type { ComponentProps } from 'react';
import { cn } from '@/lib/class-names';

export function Textarea({ className, rows = 5, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      rows={rows}
      className={cn(
        'w-full rounded-control border border-input bg-surface px-3 py-2 text-base leading-7 text-foreground placeholder:text-muted-foreground aria-invalid:border-danger',
        className,
      )}
      {...props}
    />
  );
}
