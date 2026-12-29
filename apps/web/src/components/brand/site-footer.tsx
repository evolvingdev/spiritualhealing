import { useTranslations } from 'next-intl';
import { TextLink } from '@/components/ui/text-link';

export function SiteFooter() {
  const t = useTranslations();
  return (
    <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground">
      <p>{t('Common.notMedicalAdvice')}</p>
      <ul className="mt-2 flex flex-wrap gap-x-4">
        <li>
          <TextLink href="/legal/terms" className="inline-flex min-h-touch items-center">
            {t('Legal.terms')}
          </TextLink>
        </li>
        <li>
          <TextLink href="/legal/privacy" className="inline-flex min-h-touch items-center">
            {t('Legal.privacy')}
          </TextLink>
        </li>
      </ul>
    </footer>
  );
}
