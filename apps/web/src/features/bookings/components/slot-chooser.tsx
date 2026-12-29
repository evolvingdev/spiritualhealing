import { getTranslations } from 'next-intl/server';
import { Alert } from '@/components/ui/alert';
import { TextLink } from '@/components/ui/text-link';
import { listSlots } from '@/features/directory/directory-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { LAST_PAGE, windowOfPage } from '../free-days';
import { SlotPicker } from './slot-picker';

export interface SlotChooserProps {
  readonly slug: string;
  readonly serviceId: string;
  /** `?page=` as it came: anything unexpected is the first page. */
  readonly page: string | undefined;
  readonly timeZone: string | null;
  readonly pathname: string;
}

/** Free times for a service, a month at a time, up to three months ahead. */
export async function SlotChooser({
  slug,
  serviceId,
  page: requestedPage,
  timeZone,
  pathname,
}: SlotChooserProps) {
  const t = await getTranslations('Slots');
  const page = Math.max(0, ['0', '1', '2'].indexOf(requestedPage ?? '0'));
  const window = windowOfPage(page, new Date());
  const result = await listSlots(slug, serviceId, window);
  if (!result.ok) {
    return <Alert tone="error">{t('unavailable')}</Alert>;
  }
  const { slots } = result.data;
  return (
    <div className="space-y-6">
      {slots.length === 0 ? (
        <p className="text-muted-foreground">{t('noneOnPage')}</p>
      ) : (
        <ClientMessages namespaces={['Slots']}>
          <SlotPicker
            starts={slots.map(({ startsAt }) => Date.parse(startsAt))}
            window={{ startsAt: window.startsAt.getTime(), endsAt: window.endsAt.getTime() }}
            page={page}
            timeZone={timeZone}
            pathname={pathname}
          />
        </ClientMessages>
      )}
      <nav aria-label={t('morePages')} className="flex flex-wrap gap-6">
        {page === 0 ? null : (
          <TextLink
            href={{ pathname, query: page === 1 ? {} : { page: page - 1 } }}
            className="inline-flex min-h-touch items-center"
          >
            {t('earlier')}
          </TextLink>
        )}
        {page === LAST_PAGE ? null : (
          <TextLink
            href={{ pathname, query: { page: page + 1 } }}
            className="inline-flex min-h-touch items-center"
          >
            {t('later')}
          </TextLink>
        )}
      </nav>
    </div>
  );
}
