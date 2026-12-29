import type { EarningsResponse } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pager } from '@/components/ui/pager';
import { TextLink } from '@/components/ui/text-link';
import { requireRole } from '@/features/account/require-account';
import { getEarnings } from '@/features/payments/payment-queries';
import { requirePracticeProfile } from '@/features/practice/practice-queries';
import { formatMoney } from '@/lib/format/money';
import { firstValue, type SearchParams } from '@/lib/search-params';

const PATHNAME = '/practice/earnings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Earnings');
  return { title: t('title') };
}

export default async function EarningsPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('practitioner', PATHNAME);
  const { timeZone } = await requirePracticeProfile();
  const cursor = firstValue((await searchParams).cursor);
  const earnings = await getEarnings(cursor);
  const t = await getTranslations('Earnings');
  const format = await getFormatter();
  return (
    <div className="space-y-6">
      <PageHeader
        title={t('title')}
        description={t('description')}
        back={{ href: '/practice', label: t('back') }}
      />
      <dl className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ['due', earnings.dueMinor],
            ['earned', earnings.earnedMinor],
            ['paidOut', earnings.paidOutMinor],
          ] as const
        ).map(([name, amount]) => (
          <div key={name} className="rounded-card bg-surface p-6 shadow-card">
            <dt className="text-muted-foreground">{t(name)}</dt>
            <dd className="mt-1 text-2xl font-bold">{formatMoney(format, amount)}</dd>
          </div>
        ))}
      </dl>
      {earnings.items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
      ) : (
        <Entries items={earnings.items} timeZone={timeZone} />
      )}
      <Pager
        pathname={PATHNAME}
        isFirstPage={cursor === undefined}
        nextCursor={earnings.nextCursor}
      />
    </div>
  );
}

interface EntriesProps {
  readonly items: EarningsResponse['items'];
  readonly timeZone: string;
}

async function Entries({ items, timeZone }: EntriesProps) {
  const t = await getTranslations('Earnings');
  const format = await getFormatter();
  return (
    <Card>
      <ul className="divide-y divide-border">
        {items.map(({ kind, amountMinor, occurredAt, bookingId }) => (
          <li
            key={`${kind}-${occurredAt}-${bookingId ?? ''}`}
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3"
          >
            <div>
              <p className="font-medium">{t(`kind_${kind}`)}</p>
              <p className="text-sm text-muted-foreground">
                {format.dateTime(new Date(occurredAt), { dateStyle: 'medium', timeZone })}
                {bookingId === null ? null : (
                  <>
                    {' · '}
                    <TextLink href={`/practice/bookings/${bookingId}`}>{t('seeSession')}</TextLink>
                  </>
                )}
              </p>
            </div>
            <p className="font-medium tabular-nums">{formatMoney(format, amountMinor)}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
