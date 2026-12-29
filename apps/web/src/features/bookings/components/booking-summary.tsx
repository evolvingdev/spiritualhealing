import type { ClientBooking, PractitionerBooking } from '@spiritualhealing/shared';
import { useLocale, useTranslations } from 'next-intl';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Detail } from '@/components/ui/details-list';
import { Link } from '@/i18n/navigation';
import { describeSession, type Session } from '@/lib/time/session-time';

type Status = ClientBooking['status'];

const TONES: Readonly<Record<Status, BadgeTone>> = {
  pending_payment: 'notice',
  confirmed: 'positive',
  completed: 'neutral',
  cancelled: 'negative',
  expired: 'neutral',
};

export function BookingStatus({ status }: { readonly status: Status }) {
  const t = useTranslations('Booking');
  return <Badge tone={TONES[status]}>{t(`status_${status}`)}</Badge>;
}

/** The date, the times and whose clock they are on. */
export function WhenDetail({
  session,
  timeZone,
}: {
  readonly session: Session;
  readonly timeZone: string;
}) {
  const t = useTranslations('Booking');
  const { date, time, zone } = describeSession(session, { locale: useLocale(), timeZone });
  return (
    <Detail name={t('when')}>
      <span className="block">{date}</span>
      <span className="block">{time}</span>
      <span className="block text-sm font-normal text-muted-foreground">{zone}</span>
    </Detail>
  );
}

export interface BookingCardProps {
  readonly booking: Pick<
    ClientBooking | PractitionerBooking,
    'id' | 'status' | 'serviceTitle' | 'startsAt' | 'endsAt'
  >;
  /** The other person: the practitioner for a client, the client for a practitioner. */
  readonly personName: string | null;
  readonly href: string;
  readonly timeZone: string;
  /** One below the heading the card sits under. */
  readonly headingLevel?: 'h2' | 'h3';
}

export function BookingCard({
  booking,
  personName,
  href,
  timeZone,
  headingLevel: Heading = 'h2',
}: BookingCardProps) {
  const t = useTranslations('Booking');
  const { date, time, zone } = describeSession(booking, { locale: useLocale(), timeZone });
  return (
    <article className="relative flex flex-wrap items-start justify-between gap-3 rounded-card bg-surface p-6 shadow-card hover:bg-muted">
      <div className="min-w-0">
        <Heading className="text-lg font-semibold break-words">
          <Link href={href} className="after:absolute after:inset-0">
            {date}
          </Link>
        </Heading>
        <p className="mt-1">
          {time} <span className="text-sm text-muted-foreground">({zone})</span>
        </p>
        <p className="mt-1 break-words text-muted-foreground">
          {t('withPerson', {
            service: booking.serviceTitle,
            person: personName ?? t('formerMember'),
          })}
        </p>
      </div>
      <BookingStatus status={booking.status} />
    </article>
  );
}
