import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { LogoMark } from './logo';

export function BrandLink({ href }: { readonly href: string }) {
  const t = useTranslations('Brand');
  return (
    <Link href={href} className="flex min-h-touch items-center gap-3 rounded-control">
      <LogoMark className="size-9 text-base" />
      <span className="text-lg font-semibold">{t('name')}</span>
    </Link>
  );
}
