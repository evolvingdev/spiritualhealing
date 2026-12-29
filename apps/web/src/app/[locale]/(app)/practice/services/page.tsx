import type { PractitionerServiceResponse } from '@spiritualhealing/shared';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';
import { listPracticeServices, requirePracticeProfile } from '@/features/practice/practice-queries';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/format/money';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('PracticeServices');
  return { title: t('title') };
}

export default async function PracticeServicesPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('practitioner', '/practice/services');
  await requirePracticeProfile();
  const notice = await readNotice(searchParams, ['serviceSaved']);
  const services = await listPracticeServices();
  const t = await getTranslations('PracticeServices');
  const addButton = (
    <Button asChild>
      <Link href="/practice/services/new">
        <Plus aria-hidden="true" className="size-4" />
        {t('add')}
      </Link>
    </Button>
  );
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('pageDescription')}
        back={{ href: '/practice', label: t('back') }}
      >
        {services.length === 0 ? null : addButton}
      </PageHeader>
      {notice === null ? null : <AnnouncedAlert tone="success">{t(notice)}</AnnouncedAlert>}
      {services.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')}>
          {addButton}
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {services.map((service) => (
            <li key={service.id}>
              <ServiceCard service={service} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function ServiceCard({ service }: { readonly service: PractitionerServiceResponse }) {
  const t = await getTranslations('PracticeServices');
  const format = await getFormatter();
  const titleId = `service-${service.id}`;
  return (
    <Card
      aria-labelledby={titleId}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle id={titleId} className="break-words">
            {service.title}
          </CardTitle>
          {service.isActive ? null : <Badge tone="neutral">{t('inactive')}</Badge>}
        </div>
        <p className="mt-1 text-muted-foreground">
          {t('summary', {
            price: formatMoney(format, service.priceMinor),
            minutes: service.durationMinutes,
            buffer: service.bufferMinutes,
          })}
        </p>
      </div>
      <Button asChild variant="secondary">
        <Link
          href={`/practice/services/${service.id}`}
          aria-label={t('editLabel', { title: service.title })}
        >
          {t('edit')}
        </Link>
      </Button>
    </Card>
  );
}
