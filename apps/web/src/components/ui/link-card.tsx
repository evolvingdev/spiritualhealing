import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';

export interface LinkCardProps {
  readonly href: string;
  readonly title: string;
  readonly description: string;
  /** Set to false where merely fetching the page has an effect, such as an audit entry. */
  readonly prefetch?: false;
}

/** A whole card that leads to a page. */
export function LinkCard({ href, title, description, prefetch }: LinkCardProps) {
  return (
    <Link
      href={href}
      prefetch={prefetch ?? null}
      className="flex h-full items-center justify-between gap-4 rounded-card bg-surface p-6 shadow-card hover:bg-muted"
    >
      <span>
        <span className="block text-lg font-semibold">{title}</span>
        <span className="mt-1 block text-muted-foreground">{description}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
    </Link>
  );
}
