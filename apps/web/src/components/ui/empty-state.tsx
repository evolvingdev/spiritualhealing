import type { ReactNode } from 'react';

export interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  /** What to do next, usually a button. */
  readonly children?: ReactNode;
}

/** Shown instead of an empty list: what would be here, and how to begin. */
export function EmptyState({ title, description, children }: EmptyStateProps) {
  return (
    <div className="rounded-card border border-dashed border-input bg-surface px-6 py-10 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-prose text-muted-foreground">{description}</p>
      {children === undefined ? null : <div className="mt-5">{children}</div>}
    </div>
  );
}
