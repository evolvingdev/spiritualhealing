import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Card, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { getSignedInEmail } from '@/features/account/account-queries';
import { requireAccount } from '@/features/account/require-account';
import { Link } from '@/i18n/navigation';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Account');
  return { title: t('title') };
}

export default async function AccountPage() {
  const me = await requireAccount({ returnTo: '/account' });
  const email = await getSignedInEmail();
  const t = await getTranslations('Account');
  const links = [
    { href: '/account/profile', title: t('profile'), description: t('profileDescription') },
    { href: '/account/security', title: t('security'), description: t('securityDescription') },
  ] as const;
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={email === null ? undefined : t('signedInAs', { email })}
      />
      <nav aria-label={t('title')}>
        <ul className="grid gap-4 sm:grid-cols-2">
          {links.map(({ href, title, description }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex h-full items-center justify-between gap-4 rounded-card bg-surface p-6 shadow-card hover:bg-muted"
              >
                <span>
                  <span className="block text-lg font-semibold">{title}</span>
                  <span className="mt-1 block text-muted-foreground">{description}</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Card aria-labelledby="roles-title">
        <CardTitle id="roles-title">{t('roles')}</CardTitle>
        <ul className="mt-3 flex flex-wrap gap-2">
          {me.roles.map((role) => (
            <li key={role} className="rounded-full bg-muted px-3 py-1 text-sm font-medium">
              {t(`role_${role}`)}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
