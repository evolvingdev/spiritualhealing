import { useTranslations } from 'next-intl';
import { Skeleton } from '@/components/ui/skeleton';

/** Shown at once when moving between signed-in pages, while the page is fetched. */
export default function Loading() {
  const t = useTranslations('Common');
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-40" />
      <Skeleton className="h-40" />
    </div>
  );
}
