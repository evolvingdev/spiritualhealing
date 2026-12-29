import type { MetadataRoute } from 'next';
import { getServerEnv } from '@/config/server-env';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { languageAlternates } from '@/lib/seo/public-page';

export const dynamic = 'force-dynamic';

const PUBLIC_PATHS = ['/', '/legal/terms', '/legal/privacy'] as const;

/** Every public page, in both languages. */
export default function sitemap(): MetadataRoute.Sitemap {
  const { siteUrl } = getServerEnv();
  const absolute = (path: string): string => new URL(path, siteUrl).href;
  return PUBLIC_PATHS.map((href) => ({
    url: absolute(getPathname({ href, locale: routing.defaultLocale })),
    alternates: {
      languages: Object.fromEntries(
        Object.entries(languageAlternates(href)).map(([locale, path]) => [locale, absolute(path)]),
      ),
    },
  }));
}
