import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthShell } from '@/components/brand/auth-shell';
import { TextLink } from '@/components/ui/text-link';
import { SignUpForm } from '@/features/auth/components/sign-up-form';
import { firstValue, type SearchParams } from '@/lib/search-params';
import { toSafeInternalPath } from '@/lib/security/safe-redirect';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('SignUp');
  return { title: t('title') };
}

export default async function SignUpPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  const next = toSafeInternalPath(firstValue((await searchParams).next));
  const t = await getTranslations('SignUp');
  return (
    <AuthShell title={t('title')} description={t('description')}>
      <SignUpForm next={next} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t('haveAccount')}{' '}
        <TextLink href={{ pathname: '/sign-in', query: { next } }}>{t('signIn')}</TextLink>
      </p>
    </AuthShell>
  );
}
