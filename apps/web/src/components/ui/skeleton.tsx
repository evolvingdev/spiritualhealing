import { cn } from '@/lib/class-names';

/** A quiet stand-in for content that is on its way. Decorative: announce loading separately. */
export function Skeleton({ className }: { readonly className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('rounded-card bg-border/60 motion-safe:animate-pulse', className)}
    />
  );
}
