import type { PractitionerProfileResponse } from '@spiritualhealing/shared';
import { CircleCheck, CircleDashed } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Alert } from '@/components/ui/alert';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkCard } from '@/components/ui/link-card';
import { PageHeader } from '@/components/ui/page-header';
import { TextLink } from '@/components/ui/text-link';
import { requireRole } from '@/features/account/require-account';
import { VisibilityForm } from '@/features/practice/components/visibility-form';
import { findPracticeProfile } from '@/features/practice/practice-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

const REQUIREMENTS = [
  { requirement: 'meeting_url', href: '/practice/profile' },
  { requirement: 'service', href: '/practice/services' },
  { requirement: 'availability', href: '/practice/availability' },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Practice');
  return { title: t('title') };
}

export default async function PracticePage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('practitioner', '/practice');
  const notice = await readNotice(searchParams, ['profileSaved']);
  const profile = await findPracticeProfile();
  const t = await getTranslations('Practice');
  if (profile === null) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('title')} />
        <EmptyState title={t('beginTitle')} description={t('beginDescription')}>
          <Button asChild>
            <Link href="/practice/profile">{t('begin')}</Link>
          </Button>
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={profile.displayName}>
        <VisibilityBadge profile={profile} />
      </PageHeader>
      {notice === null ? null : <AnnouncedAlert tone="success">{t(notice)}</AnnouncedAlert>}
      {profile.isSuspended ? <Alert tone="error">{t('suspendedNotice')}</Alert> : null}
      <VisibilityCard profile={profile} />
      <nav aria-label={t('manage')}>
        <ul className="grid gap-4 sm:grid-cols-2">
          {(['bookings', 'earnings', 'profile', 'services', 'availability'] as const).map(
            (section) => (
              <li key={section}>
                <LinkCard
                  href={`/practice/${section}`}
                  title={t(section)}
                  description={t(`${section}Description`)}
                />
              </li>
            ),
          )}
        </ul>
      </nav>
    </div>
  );
}

async function VisibilityBadge({ profile }: { readonly profile: PractitionerProfileResponse }) {
  const t = await getTranslations('Practice');
  if (profile.isSuspended) {
    return <Badge tone="negative">{t('statusSuspended')}</Badge>;
  }
  return profile.status === 'published' ? (
    <Badge tone="positive">{t('statusPublished')}</Badge>
  ) : (
    <Badge tone="neutral">{t('statusDraft')}</Badge>
  );
}

async function VisibilityCard({ profile }: { readonly profile: PractitionerProfileResponse }) {
  const t = await getTranslations('Practice');
  const isPublished = profile.status === 'published';
  const missing = profile.missingForPublication;
  return (
    <Card aria-labelledby="visibility-title" className="space-y-5">
      <div>
        <CardTitle id="visibility-title">
          {isPublished ? t('publishedTitle') : t('draftTitle')}
        </CardTitle>
        <CardDescription>
          {isPublished ? t('publishedDescription') : t('draftDescription')}
        </CardDescription>
      </div>
      <ul className="space-y-1">
        {REQUIREMENTS.map(({ requirement, href }) => {
          const isMissing = missing.includes(requirement);
          const Icon = isMissing ? CircleDashed : CircleCheck;
          return (
            <li key={requirement} className="flex min-h-touch items-center gap-3">
              <Icon
                aria-hidden="true"
                className={`size-5 shrink-0 ${isMissing ? 'text-muted-foreground' : 'text-success'}`}
              />
              {isMissing ? (
                <TextLink href={href} className="flex min-h-touch items-center">
                  {t(`missing_${requirement}`)}
                </TextLink>
              ) : (
                <span>{t(`done_${requirement}`)}</span>
              )}
            </li>
          );
        })}
      </ul>
      {isPublished && !profile.isSuspended ? (
        <p>
          <TextLink
            href={`/practitioners/${profile.slug}`}
            className="inline-flex min-h-touch items-center"
          >
            {t('seePublicProfile')}
          </TextLink>
        </p>
      ) : null}
      <ClientMessages namespaces={['Practice']}>
        <VisibilityForm isPublished={isPublished} isReady={missing.length === 0} />
      </ClientMessages>
    </Card>
  );
}
