import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { z } from 'zod';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pager } from '@/components/ui/pager';
import { requireRole } from '@/features/account/require-account';
import { listPayoutsDue } from '@/features/admin/admin-queries';
import { RecordPayoutForm } from '@/features/admin/components/record-payout-form';
import { ClientMessages } from '@/i18n/client-messages';
import { formatMoney, paiseToRupees } from '@/lib/format/money';
import { readNotice } from '@/lib/notice';
import { firstValue, type SearchParams } from '@/lib/search-params';

const PATHNAME = '/admin/payouts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('AdminPayouts');
  return { title: t('title') };
}

export default async function PayoutsPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('admin', PATHNAME);
  const cursor = z.uuid().safeParse(firstValue((await searchParams).cursor)).data;
  const notice = await readNotice(searchParams, ['recorded']);
  const { items, nextCursor } = await listPayoutsDue(cursor);
  const t = await getTranslations('AdminPayouts');
  const format = await getFormatter();
  return (
    <ClientMessages namespaces={['AdminPayouts']}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title={t('title')}
          description={t('description')}
          back={{ href: '/admin', label: t('back') }}
        />
        {notice === null ? null : <AnnouncedAlert tone="success">{t(notice)}</AnnouncedAlert>}
        {items.length === 0 ? (
          <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
        ) : (
          <ul className="space-y-4">
            {items.map(({ practitionerId, displayName, dueMinor }) => (
              // The key changes with the balance, so a recorded transfer leaves a fresh form.
              <li key={`${practitionerId}-${String(dueMinor)}`}>
                <article className="space-y-5 rounded-card bg-surface p-6 shadow-card">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold break-words">
                        {displayName ?? t('unnamed')}
                      </h2>
                      <p className="font-mono text-sm break-all text-muted-foreground">
                        {practitionerId}
                      </p>
                    </div>
                    <p className="text-2xl font-bold tabular-nums">
                      {formatMoney(format, dueMinor)}
                    </p>
                  </div>
                  <RecordPayoutForm
                    practitionerId={practitionerId}
                    due={paiseToRupees(dueMinor)}
                    idempotencyKey={crypto.randomUUID()}
                  />
                </article>
              </li>
            ))}
          </ul>
        )}
        <Pager pathname={PATHNAME} isFirstPage={cursor === undefined} nextCursor={nextCursor} />
      </div>
    </ClientMessages>
  );
}
