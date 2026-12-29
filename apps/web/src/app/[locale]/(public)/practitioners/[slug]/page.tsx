import type { PublicServiceList } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { TextLink } from '@/components/ui/text-link';
import { Initials, Languages, Specialities } from '@/features/directory/components';
import { getPractitioner, listServices } from '@/features/directory/directory-queries';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/format/money';
import { publicPageMetadata } from '@/lib/seo/public-page';

interface PractitionerPageProps {
  readonly params: Promise<{ readonly slug: string }>;
}

export async function generateMetadata({ params }: PractitionerPageProps): Promise<Metadata> {
  const { slug, displayName, headline } = await getPractitioner((await params).slug);
  return publicPageMetadata({
    locale: await getLocale(),
    href: `/practitioners/${slug}`,
    title: displayName,
    description: headline,
  });
}

export default async function PractitionerPage({ params }: PractitionerPageProps) {
  const { slug } = await params;
  const [practitioner, services] = await Promise.all([getPractitioner(slug), listServices(slug)]);
  const t = await getTranslations('Directory');
  return (
    <div className="space-y-8">
      <TextLink href="/practitioners" className="inline-flex min-h-touch items-center">
        {t('allPractitioners')}
      </TextLink>
      <header className="flex flex-wrap items-center gap-5">
        <Initials name={practitioner.displayName} className="size-20 text-2xl" />
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-3xl font-bold break-words">{practitioner.displayName}</h1>
          <p className="mt-1 text-lg break-words text-muted-foreground">{practitioner.headline}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            <Languages codes={practitioner.languages} />
          </p>
        </div>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="services-title" className="space-y-4 lg:order-last">
          <h2 id="services-title" className="text-xl font-semibold">
            {t('services')}
          </h2>
          {services.length === 0 ? (
            <p className="text-muted-foreground">{t('noServices')}</p>
          ) : (
            <ul className="space-y-4">
              {services.map((service) => (
                <li key={service.id}>
                  <ServiceOffer service={service} slug={slug} />
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">{t('refundRule')}</p>
        </section>
        <Card aria-labelledby="about-title" className="min-w-0 space-y-5">
          <CardTitle id="about-title">{t('about')}</CardTitle>
          <p className="leading-7 break-words whitespace-pre-line">{practitioner.bio}</p>
          <Specialities items={practitioner.specialities} />
        </Card>
      </div>
    </div>
  );
}

interface ServiceOfferProps {
  readonly service: PublicServiceList['items'][number];
  readonly slug: string;
}

async function ServiceOffer({ service, slug }: ServiceOfferProps) {
  const t = await getTranslations('Directory');
  const format = await getFormatter();
  return (
    <article className="space-y-3 rounded-card bg-surface p-6 shadow-card">
      <h3 className="text-lg font-semibold break-words">{service.title}</h3>
      <p className="font-medium">
        {t('priceAndLength', {
          price: formatMoney(format, service.priceMinor),
          minutes: service.durationMinutes,
        })}
      </p>
      {service.description === '' ? null : (
        <p className="break-words whitespace-pre-line text-muted-foreground">
          {service.description}
        </p>
      )}
      <Button asChild width="full">
        <Link
          href={`/practitioners/${slug}/book/${service.id}`}
          aria-label={t('chooseTimeFor', { service: service.title })}
        >
          {t('chooseTime')}
        </Link>
      </Button>
    </article>
  );
}
