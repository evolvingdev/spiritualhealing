import type { MetadataRoute } from 'next';
import { getServerEnv } from '@/config/server-env';

/** Reads SITE_URL when asked, not at build time: one build runs in every environment. */
export const dynamic = 'force-dynamic';

/**
 * Crawlers may fetch every page: the private ones answer with `noindex` (or a sign-in page), and
 * a page blocked here could still be listed, because its `noindex` would never be read.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${getServerEnv().siteUrl}/sitemap.xml`,
  };
}
