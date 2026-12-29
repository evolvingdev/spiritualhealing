import { getLocale } from 'next-intl/server';
import { requireAccount } from '@/features/account/require-account';
import { redirect } from '@/i18n/navigation';

/** Where signing in leads: each role begins in its own section. */
export default async function StartPage(): Promise<never> {
  const { roles } = await requireAccount({ returnTo: '/start' });
  const href = roles.includes('admin')
    ? '/admin/practitioners'
    : roles.includes('practitioner')
      ? '/practice'
      : roles.includes('client')
        ? '/dashboard'
        : '/account';
  return redirect({ href, locale: await getLocale() });
}
