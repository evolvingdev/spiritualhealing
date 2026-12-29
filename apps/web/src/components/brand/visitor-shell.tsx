import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { BrandLink } from './brand-link';
import { SiteFooter } from './site-footer';

/** Layout for public pages, for someone who is not signed in. */
export function VisitorShell({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('Home');
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-2 px-4 py-2">
          <BrandLink href="/" />
          <div className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link href="/practitioners">{t('findPractitioner')}</Link>
            </Button>
            <LocaleSwitcher />
            <Button asChild variant="secondary" className="px-3 sm:px-4">
              <Link href="/sign-in">{t('signIn')}</Link>
            </Button>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
