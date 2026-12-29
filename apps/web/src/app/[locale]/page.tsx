import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { VisitorShell } from '@/components/brand/visitor-shell';
import { HomePage } from '@/features/home/home-page';
import { redirect } from '@/i18n/navigation';
import { DEFAULT_SIGNED_IN_PATH } from '@/lib/security/safe-redirect';
import { publicPageMetadata } from '@/lib/seo/public-page';
import { createSupabaseServerClient } from '@/lib/supabase/server-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Home');
  return publicPageMetadata({
    locale: await getLocale(),
    href: '/',
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default async function Page() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  if (data !== null) {
    redirect({ href: DEFAULT_SIGNED_IN_PATH, locale: await getLocale() });
  }
  return (
    <VisitorShell>
      <HomePage />
    </VisitorShell>
  );
}
