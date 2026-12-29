import type { ReactNode } from 'react';

/** Facts about one thing, each with its name. */
export function DetailsList({ children }: { readonly children: ReactNode }) {
  return <dl className="divide-y divide-border">{children}</dl>;
}

export function Detail({
  name,
  children,
}: {
  readonly name: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[11rem_1fr]">
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="min-w-0 font-medium break-words">{children}</dd>
    </div>
  );
}
