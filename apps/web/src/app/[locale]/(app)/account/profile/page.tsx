import { DISPLAY_NAME_MAX_LENGTH } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ProfileForm } from '@/features/account/components/profile-form';
import { getProfile } from '@/features/account/profile-queries';
import { requireAccount } from '@/features/account/require-account';
import { ClientMessages } from '@/i18n/client-messages';
import { unwrap } from '@/lib/api/unwrap';
import { firstValue, type SearchParams } from '@/lib/search-params';
import { toSafeInternalPath } from '@/lib/security/safe-redirect';
import { listTimeZones, TIME_ZONE_ALIASES } from '@/lib/time/time-zones';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Profile');
  return { title: t('title') };
}

export default async function ProfilePage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireAccount({ returnTo: '/account/profile' });
  const requestedNext = firstValue((await searchParams).next);
  const next = requestedNext === undefined ? undefined : toSafeInternalPath(requestedNext);
  const profile = unwrap(await getProfile());
  const t = await getTranslations('Profile');
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={t('title')}
        description={next === undefined ? t('description') : t('neededFirst')}
        back={next === undefined ? { href: '/account', label: t('back') } : undefined}
      />
      <Card>
        <ClientMessages namespaces={['Profile']}>
          <ProfileForm
            profile={profile}
            timeZones={listTimeZones()}
            timeZoneAliases={TIME_ZONE_ALIASES}
            displayNameMaxLength={DISPLAY_NAME_MAX_LENGTH}
            next={next}
          />
        </ClientMessages>
      </Card>
    </div>
  );
}
