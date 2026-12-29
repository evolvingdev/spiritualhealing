import { CURRENT_POLICY_VERSIONS } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { PRIVACY_NOTICE } from '@/features/legal/content/privacy-notice';
import { LegalDocumentView } from '@/features/legal/components/legal-document-view';
import { publicPageMetadata } from '@/lib/seo/public-page';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return publicPageMetadata({
    locale,
    href: '/legal/privacy',
    title: PRIVACY_NOTICE[locale].title,
  });
}

export default async function PrivacyNoticePage() {
  const locale = await getLocale();
  return (
    <LegalDocumentView
      document={PRIVACY_NOTICE[locale]}
      version={CURRENT_POLICY_VERSIONS.privacy_notice}
    />
  );
}
