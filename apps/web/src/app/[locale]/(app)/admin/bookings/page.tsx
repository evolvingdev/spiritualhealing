import type { AdminBooking } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pager } from '@/components/ui/pager';
import { TextLink } from '@/components/ui/text-link';
import { requireRole } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { listAllBookings } from '@/features/admin/admin-queries';
import { CancelAnyBooking } from '@/features/admin/components/cancel-any-booking';
import { readBookingListRequest } from '@/features/bookings/booking-queries';
import { BookingStatus } from '@/features/bookings/components/booking-summary';
import { PeriodTabs } from '@/features/bookings/components/period-tabs';
import { ClientMessages } from '@/i18n/client-messages';
import { formatMoney } from '@/lib/format/money';
import { readNotice } from '@/lib/notice';
import { firstValue, type SearchParams } from '@/lib/search-params';
import { describeSession } from '@/lib/time/session-time';

const PATHNAME = '/admin/bookings';
const idSchema = z.uuid();

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('AdminBookings');
  return { title: t('title') };
}

export default async function AdminBookingsPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('admin', PATHNAME);
  const query = await searchParams;
  const { period, cursor } = await readBookingListRequest(searchParams);
  // A member can be chosen on the access page; anything else in the address is ignored.
  const person = {
    clientId: idSchema.safeParse(firstValue(query.clientId)).data,
    practitionerId: idSchema.safeParse(firstValue(query.practitionerId)).data,
  };
  const filter = Object.fromEntries(
    Object.entries(person).flatMap(([name, id]) => (id === undefined ? [] : [[name, id]])),
  ) as Readonly<Record<string, string>>;
  const [{ items, nextCursor }, timeZone] = await Promise.all([
    listAllBookings({ period, cursor, ...person }),
    getViewerTimeZone(),
  ]);
  const notice = await readNotice(searchParams, ['cancelled', 'changed']);
  const place = {
    ...filter,
    ...(period === 'past' ? { period } : {}),
    ...(cursor === undefined ? {} : { cursor }),
  };
  const returnTo = `${PATHNAME}?${new URLSearchParams(place).toString()}`;
  const t = await getTranslations('AdminBookings');
  return (
    <ClientMessages namespaces={['AdminBookings']}>
      <div className="space-y-6">
        <PageHeader
          title={t('title')}
          description={t('description')}
          back={{ href: '/admin', label: t('back') }}
        />
        {notice === null ? null : (
          <AnnouncedAlert tone={notice === 'cancelled' ? 'success' : 'error'} occasion={items}>
            {t(notice)}
          </AnnouncedAlert>
        )}
        {Object.keys(filter).length === 0 ? null : (
          <Alert tone="info">
            {t('filtered')} <TextLink href={PATHNAME}>{t('showAll')}</TextLink>
          </Alert>
        )}
        <PeriodTabs pathname={PATHNAME} current={period} query={filter} />
        {items.length === 0 ? (
          <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
        ) : (
          <ul className="space-y-4">
            {items.map((booking) => (
              <li key={booking.id}>
                <AdminBookingCard booking={booking} timeZone={timeZone} returnTo={returnTo} />
              </li>
            ))}
          </ul>
        )}
        <Pager
          pathname={PATHNAME}
          query={{ ...filter, ...(period === 'past' ? { period } : {}) }}
          isFirstPage={cursor === undefined}
          nextCursor={nextCursor}
        />
      </div>
    </ClientMessages>
  );
}

interface AdminBookingCardProps {
  readonly booking: AdminBooking;
  readonly timeZone: string;
  readonly returnTo: string;
}

/** IDs, not names: enough to act on a request, without showing who meets whom. */
async function AdminBookingCard({ booking, timeZone, returnTo }: AdminBookingCardProps) {
  const t = await getTranslations('AdminBookings');
  const format = await getFormatter();
  const { date, time, zone } = describeSession(booking, { locale: await getLocale(), timeZone });
  const price = formatMoney(format, booking.priceMinor);
  const ids = [
    ['bookingId', booking.id],
    ['clientId', booking.clientId],
    ['practitionerId', booking.practitionerId],
  ] as const;
  return (
    <article className="space-y-4 rounded-card bg-surface p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{date}</h2>
          <p>
            {time} <span className="text-sm text-muted-foreground">({zone})</span>
          </p>
          <p className="mt-1 text-muted-foreground">{price}</p>
        </div>
        <BookingStatus status={booking.status} />
      </div>
      <dl className="space-y-1 text-sm">
        {ids.map(([name, id]) => (
          <div key={name} className="flex flex-wrap gap-x-2">
            <dt className="text-muted-foreground">{t(name)}</dt>
            <dd className="min-w-0 font-mono break-all">{id ?? t('erased')}</dd>
          </div>
        ))}
      </dl>
      {booking.canCancel ? (
        <CancelAnyBooking
          bookingId={booking.id}
          session={`${date}, ${time}`}
          returnTo={returnTo}
          consequence={t('consequence', { amount: price })}
        />
      ) : null}
    </article>
  );
}
