import type { ConsentResponse } from '@spiritualhealing/shared';
import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ReauthenticationPrompt } from '@/features/account/components/reauthentication-prompt';
import { requireAccount } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { listConsents } from '@/features/consents/consent-queries';
import { DeleteAccountForm } from '@/features/privacy/components/delete-account-form';
import { WithdrawConsent } from '@/features/privacy/components/withdraw-consent';
import { ClientMessages } from '@/i18n/client-messages';
import { getPathname } from '@/i18n/navigation';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

const PATHNAME = '/account/privacy';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Privacy');
  return { title: t('title') };
}

export default async function PrivacyPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  // A person's rights do not depend on accepting the current terms.
  await requireAccount({ returnTo: PATHNAME, allowPendingPolicies: true });
  const notice = await readNotice(searchParams, ['signInAgain', 'exportFailed', 'withdrawn']);
  const consents = await listConsents();
  const t = await getTranslations('Privacy');
  const exportUrl = getPathname({ href: `${PATHNAME}/export`, locale: await getLocale() });
  return (
    <ClientMessages namespaces={['Privacy']}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title={t('title')}
          description={t('description')}
          back={{ href: '/account', label: t('back') }}
        />
        {notice === 'withdrawn' ? (
          <AnnouncedAlert tone="success">{t('withdrawn')}</AnnouncedAlert>
        ) : null}
        <Card aria-labelledby="consents-title">
          <CardTitle id="consents-title">{t('consentsTitle')}</CardTitle>
          <ul className="mt-3 divide-y divide-border">
            {consents.map((consent) => (
              <li key={consent.purpose} className="py-5 last:pb-0">
                <Consent consent={consent} />
              </li>
            ))}
          </ul>
        </Card>
        <Card aria-labelledby="export-title" className="space-y-4">
          <div>
            <CardTitle id="export-title">{t('exportTitle')}</CardTitle>
            <CardDescription>{t('exportDescription')}</CardDescription>
          </div>
          {notice === 'signInAgain' ? <ReauthenticationPrompt returnTo={PATHNAME} /> : null}
          {notice === 'exportFailed' ? (
            <AnnouncedAlert tone="error">{t('exportFailed')}</AnnouncedAlert>
          ) : null}
          {/* A plain form: the answer is a file, not a page. */}
          <form method="post" action={exportUrl}>
            <Button type="submit" variant="secondary">
              <Download aria-hidden="true" className="size-4" />
              {t('export')}
            </Button>
          </form>
        </Card>
        <Card aria-labelledby="delete-title" className="space-y-4">
          <div>
            <CardTitle id="delete-title">{t('deleteAccount')}</CardTitle>
            <CardDescription>{t('deleteDescription')}</CardDescription>
          </div>
          <DeleteAccountForm />
        </Card>
      </div>
    </ClientMessages>
  );
}

async function Consent({ consent }: { readonly consent: ConsentResponse }) {
  const t = await getTranslations('Privacy');
  const format = await getFormatter();
  const { purpose, isGranted, decidedAt } = consent;
  const decided =
    decidedAt === null
      ? t('neverAsked')
      : t(isGranted ? 'grantedOn' : 'withdrawnOn', {
          date: format.dateTime(new Date(decidedAt), {
            dateStyle: 'medium',
            timeZone: await getViewerTimeZone(),
          }),
        });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-medium">{t(purpose)}</h3>
        <Badge tone={isGranted ? 'positive' : 'neutral'}>
          {isGranted ? t('granted') : t('notGranted')}
        </Badge>
      </div>
      <p className="text-muted-foreground">{t(`${purpose}Description`)}</p>
      <p className="text-sm text-muted-foreground">{decided}</p>
      {isGranted ? <WithdrawConsent purpose={purpose} /> : null}
    </div>
  );
}
