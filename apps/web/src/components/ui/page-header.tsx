import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { TextLink } from './text-link';

export interface PageHeaderProps {
  readonly title: string;
  readonly description?: string | undefined;
  readonly back?: { readonly href: string; readonly label: string } | undefined;
  /** Shown beside the title, e.g. a status or the page's main button. */
  readonly children?: ReactNode;
}

/** The heading every signed-in page starts with. */
export function PageHeader({ title, description, back, children }: PageHeaderProps) {
  return (
    <div>
      {back === undefined ? null : (
        <TextLink href={back.href} className="mb-2 inline-flex min-h-touch items-center gap-2">
          <ArrowLeft aria-hidden="true" className="size-4" />
          {back.label}
        </TextLink>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="text-3xl font-bold break-words">{title}</h1>
          {description === undefined ? null : (
            <p className="mt-2 max-w-prose break-words text-muted-foreground">{description}</p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
