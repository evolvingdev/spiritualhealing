import type { Metadata } from 'next';
import { getPathname } from '@/i18n/navigation';
import { routing, type Locale } from '@/i18n/routing';

/** The same page in each language, for search engines. */
export function languageAlternates(href: string): Record<string, string> {
  return Object.fromEntries(
    routing.locales.map((locale) => [locale, getPathname({ href, locale })]),
  );
}

export interface PublicPage {
  readonly locale: Locale;
  readonly href: string;
  readonly title: string;
  readonly description?: string;
}

/** Metadata of a page anyone may find. Every other page is kept out of search engines. */
export function publicPageMetadata({ locale, href, title, description }: PublicPage): Metadata {
  const url = getPathname({ href, locale });
  const text = description === undefined ? { title } : { title, description };
  return {
    ...text,
    robots: { index: true, follow: true },
    alternates: { canonical: url, languages: languageAlternates(href) },
    openGraph: { ...text, url, locale: locale.replace('-', '_'), type: 'website' },
  };
}
