import type { MetadataRoute } from 'next';
import { getServerEnv } from '@/config/server-env';
import { listPractitioners } from '@/features/directory/directory-queries';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { languageAlternates } from '@/lib/seo/public-page';

export const dynamic = 'force-dynamic';

const PUBLIC_PATHS = ['/', '/practitioners', '/legal/terms', '/legal/privacy'];
const PAGE_SIZE = 50;
/** Bounds the work one request can cause: 1,000 profiles. */
const MAX_PAGES = 20;

/** Every public page, in both languages. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { siteUrl } = getServerEnv();
  const absolute = (path: string): string => new URL(path, siteUrl).href;
  return [...PUBLIC_PATHS, ...(await listProfilePaths())].map((href) => ({
    url: absolute(getPathname({ href, locale: routing.defaultLocale })),
    alternates: {
      languages: Object.fromEntries(
        Object.entries(languageAlternates(href)).map(([locale, path]) => [locale, absolute(path)]),
      ),
    },
  }));
}

/** If the directory cannot be read, the sitemap still lists the pages that never change. */
async function listProfilePaths(): Promise<string[]> {
  const paths: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await listPractitioners({ cursor, limit: PAGE_SIZE });
    if (!result.ok) {
      return paths;
    }
    paths.push(...result.data.items.map(({ slug }) => `/practitioners/${slug}`));
    if (result.data.nextCursor === null) {
      return paths;
    }
    cursor = result.data.nextCursor;
  }
  return paths;
}
