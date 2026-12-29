import { SESSION_LANGUAGES } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { getProfile } from '@/features/account/profile-queries';
import { requireRole } from '@/features/account/require-account';
import { PracticeProfileForm } from '@/features/practice/components/practice-profile-form';
import { findPracticeProfile } from '@/features/practice/practice-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { unwrap } from '@/lib/api/unwrap';
import { languageNamer } from '@/lib/format/languages';
import { listTimeZones, TIME_ZONE_ALIASES } from '@/lib/time/time-zones';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('PracticeProfile');
  return { title: t('title') };
}

export default async function PracticeProfilePage() {
  await requireRole('practitioner', '/practice/profile');
  const profile = (await findPracticeProfile()) ?? (await startFromAccount());
  const nameOf = languageNamer(await getLocale());
  const t = await getTranslations('PracticeProfile');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('title')}
        description={t('pageDescription')}
        back={{ href: '/practice', label: t('back') }}
      />
      <Card>
        <ClientMessages namespaces={['PracticeProfile']}>
          <PracticeProfileForm
            profile={profile}
            languages={SESSION_LANGUAGES.map((value) => ({ value, label: nameOf(value) }))}
            timeZones={listTimeZones()}
            timeZoneAliases={TIME_ZONE_ALIASES}
          />
        </ClientMessages>
      </Card>
    </div>
  );
}

/** A first profile begins with the name and time zone the person has already given us. */
async function startFromAccount() {
  const { displayName, timeZone } = unwrap(await getProfile());
  return { displayName: displayName ?? '', ...(timeZone === null ? {} : { timeZone }) };
}
