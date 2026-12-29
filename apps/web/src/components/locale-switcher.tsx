'use client';

import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { LANGUAGE_NAMES } from '@/i18n/language-names';
import { routing } from '@/i18n/routing';
import { cn } from '@/lib/class-names';

export function LocaleSwitcher() {
  const t = useTranslations('Common');
  const current = useLocale();
  const pathname = usePathname();
  const query = Object.fromEntries(useSearchParams());
  return (
    <nav aria-label={t('language')} className="flex gap-1 text-sm">
      {routing.locales.map((locale) => (
        <Link
          key={locale}
          href={{ pathname, query }}
          locale={locale}
          lang={locale}
          aria-current={locale === current ? 'true' : undefined}
          className={cn(
            'min-h-touch items-center rounded-control px-3',
            // On a phone there is room only for the language one can switch to.
            locale === current
              ? 'hidden font-semibold text-foreground sm:flex'
              : 'flex text-link underline underline-offset-4 hover:no-underline',
          )}
        >
          {LANGUAGE_NAMES[locale]}
        </Link>
      ))}
    </nav>
  );
}
