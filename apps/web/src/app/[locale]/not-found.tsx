import { getLocale, getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getPathname } from '@/i18n/navigation';

export default async function NotFoundPage() {
  const t = await getTranslations('NotFound');
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md items-center px-4">
      <Card className="w-full space-y-4 text-center">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
        <Button asChild>
          {/* A full page load: this page also stands in for a payment page that does not exist. */}
          <a href={getPathname({ href: '/', locale: await getLocale() })}>{t('home')}</a>
        </Button>
      </Card>
    </main>
  );
}
