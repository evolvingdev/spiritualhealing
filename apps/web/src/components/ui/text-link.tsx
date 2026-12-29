import type { ComponentProps } from 'react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/class-names';

/** A link inside or beside text. Underlined, so it is recognisable without its colour. */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn('text-link underline underline-offset-4 hover:no-underline', className)}
      {...props}
    />
  );
}
