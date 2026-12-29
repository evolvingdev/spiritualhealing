import { LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { Button } from '@/components/ui/button';
import { signOut } from '@/features/auth/actions/sign-out';
import { navigationForBar, type NavigationItem } from '@/features/navigation/navigation';
import { NavigationLinks } from '@/features/navigation/navigation-links';
import { DEFAULT_SIGNED_IN_PATH } from '@/lib/security/safe-redirect';
import { BrandLink } from './brand-link';
import { SiteFooter } from './site-footer';

export interface AppShellProps {
  readonly navigation: readonly NavigationItem[];
  readonly children: ReactNode;
}

/**
 * Layout for someone who is signed in. The sections sit in the header on wide screens and in a
 * bar within thumb's reach on phones; only one of the two is ever displayed.
 */
export function AppShell({ navigation, children }: AppShellProps) {
  const t = useTranslations('Common');
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="border-b border-border bg-surface print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2">
          <BrandLink href={DEFAULT_SIGNED_IN_PATH} />
          <div className="hidden flex-1 px-4 md:block">
            <NavigationLinks items={navigation} placement="header" />
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <LocaleSwitcher />
            <form action={signOut}>
              <Button type="submit" variant="secondary" className="px-3 sm:px-4">
                <LogOut aria-hidden="true" className="size-4" />
                <span className="sr-only sm:not-sr-only">{t('signOut')}</span>
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {children}
      </main>
      {/* Room at the end of the page, so the bar never covers the last lines. */}
      <div className="pb-20 md:pb-0 print:hidden">
        <SiteFooter />
      </div>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
        <NavigationLinks items={navigationForBar(navigation)} placement="bar" />
      </div>
    </div>
  );
}
