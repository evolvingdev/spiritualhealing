import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Card, CardTitle } from '@/components/ui/card';
import { LinkCard } from '@/components/ui/link-card';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';
import { ConsentForm } from '@/features/consents/components/consent-form';
import { hasConsent } from '@/features/consents/consent-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

const SECTIONS = ['mood', 'practices', 'journal'] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Tracking');
  return { title: t('title') };
}

export default async function TrackingPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('client', '/tracking');
  const notice = await readNotice(searchParams, ['consentGiven']);
  const isAllowed = await hasConsent('self_tracking');
  const t = await getTranslations();
  return (
    <div className="space-y-6">
      <PageHeader title={t('Tracking.title')} description={t('Tracking.description')} />
      {notice !== null && isAllowed ? (
        <AnnouncedAlert tone="success">{t('Consent.given')}</AnnouncedAlert>
      ) : null}
      {isAllowed ? (
        <ul className="grid gap-4 md:grid-cols-3">
          {SECTIONS.map((section) => (
            <li key={section}>
              <LinkCard
                href={`/tracking/${section}`}
                title={t(`Tracking.${section}`)}
                description={t(`Tracking.${section}Description`)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <Card aria-labelledby="consent-title" className="max-w-2xl space-y-5">
          <CardTitle id="consent-title">{t('Consent.self_tracking_title')}</CardTitle>
          <ClientMessages namespaces={['Consent']}>
            <ConsentForm purpose="self_tracking" returnTo="/tracking" />
          </ClientMessages>
        </Card>
      )}
    </div>
  );
}
