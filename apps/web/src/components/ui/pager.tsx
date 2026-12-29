import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Button } from './button';
import { TextLink } from './text-link';

export interface PagerProps {
  readonly pathname: string;
  /** What else the address holds, such as the chosen tab. */
  readonly query?: Readonly<Record<string, string>>;
  readonly isFirstPage: boolean;
  readonly nextCursor: string | null;
}

/** Moves through a long list. The place in the list is in the address, so it survives a reload. */
export function Pager({ pathname, query = {}, isFirstPage, nextCursor }: PagerProps) {
  const t = useTranslations('Common');
  if (isFirstPage && nextCursor === null) {
    return null;
  }
  return (
    <nav aria-label={t('pages')} className="flex flex-wrap items-center gap-4">
      {isFirstPage ? null : (
        <TextLink
          href={{ pathname, query: { ...query } }}
          className="inline-flex min-h-touch items-center"
        >
          {t('firstPage')}
        </TextLink>
      )}
      {nextCursor === null ? null : (
        <Button asChild variant="secondary">
          <Link href={{ pathname, query: { ...query, cursor: nextCursor } }}>{t('nextPage')}</Link>
        </Button>
      )}
    </nav>
  );
}
