import type { AvailabilityExceptionResponse } from '@spiritualhealing/shared';
import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { SubmitButton } from '@/components/forms/submit-button';
import { AnnouncedAlert } from '@/components/ui/announced-alert';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/features/account/require-account';
import { removeAvailabilityException } from '@/features/practice/availability-actions';
import { ExceptionForm } from '@/features/practice/components/exception-form';
import { WeeklyHoursForm } from '@/features/practice/components/weekly-hours-form';
import {
  getWeeklyHours,
  listAvailabilityExceptions,
  requirePracticeProfile,
} from '@/features/practice/practice-queries';
import { ClientMessages } from '@/i18n/client-messages';
import { readNotice } from '@/lib/notice';
import type { SearchParams } from '@/lib/search-params';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('PracticeAvailability');
  return { title: t('title') };
}

export default async function PracticeAvailabilityPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  await requireRole('practitioner', '/practice/availability');
  const notice = await readNotice(searchParams, ['exceptionRemoved', 'exceptionNotRemoved']);
  const { timeZone } = await requirePracticeProfile();
  const [hours, exceptions] = await Promise.all([getWeeklyHours(), listAvailabilityExceptions()]);
  const t = await getTranslations('PracticeAvailability');
  return (
    <ClientMessages namespaces={['PracticeAvailability']}>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title={t('title')}
          description={t('pageDescription', { timeZone: timeZone.replaceAll('_', ' ') })}
          back={{ href: '/practice', label: t('back') }}
        />
        <Card aria-labelledby="weekly-title">
          <CardTitle id="weekly-title">{t('weeklyTitle')}</CardTitle>
          <CardDescription>{t('weeklyDescription')}</CardDescription>
          <div className="mt-4">
            <WeeklyHoursForm hours={hours} />
          </div>
        </Card>
        <Card aria-labelledby="exceptions-title">
          <CardTitle id="exceptions-title">{t('exceptionsTitle')}</CardTitle>
          <CardDescription>{t('exceptionsDescription')}</CardDescription>
          {notice === null ? null : (
            <AnnouncedAlert
              tone={notice === 'exceptionRemoved' ? 'success' : 'error'}
              occasion={exceptions}
              className="mt-4"
            >
              {t(notice)}
            </AnnouncedAlert>
          )}
          <Exceptions exceptions={exceptions} timeZone={timeZone} />
          <div className="mt-6 border-t border-border pt-6">
            <ExceptionForm />
          </div>
        </Card>
      </div>
    </ClientMessages>
  );
}

interface ExceptionsProps {
  readonly exceptions: readonly AvailabilityExceptionResponse[];
  readonly timeZone: string;
}

async function Exceptions({ exceptions, timeZone }: ExceptionsProps) {
  const t = await getTranslations('PracticeAvailability');
  const format = await getFormatter();
  if (exceptions.length === 0) {
    return <p className="mt-4 text-muted-foreground">{t('noExceptions')}</p>;
  }
  return (
    <ul className="mt-4 space-y-3">
      {exceptions.map(({ id, kind, startsAt, endsAt }) => {
        const period = format.dateTimeRange(new Date(startsAt), new Date(endsAt), {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone,
        });
        return (
          <li
            key={id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border p-3"
          >
            <span>
              <span className="block font-medium">{t(kind)}</span>
              <span className="block text-sm text-muted-foreground">{period}</span>
            </span>
            <form action={removeAvailabilityException}>
              <input type="hidden" name="exceptionId" value={id} />
              <SubmitButton
                variant="secondary"
                aria-label={t('removeException', { kind: t(kind), period })}
              >
                {t('remove')}
              </SubmitButton>
            </form>
          </li>
        );
      })}
    </ul>
  );
}
