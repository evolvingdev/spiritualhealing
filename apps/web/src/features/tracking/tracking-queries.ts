import {
  journalEntryListSchema,
  journalEntrySchema,
  moodEntryListSchema,
  practiceListSchema,
  practiceLogListSchema,
  practiceSummarySchema,
  type JournalEntry,
  type JournalEntryList,
  type MoodEntry,
  type Practice,
  type PracticeLogList,
  type PracticeSummary,
} from '@spiritualhealing/shared';
import { notFound } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { cache } from 'react';
import { requireRole } from '@/features/account/require-account';
import { getViewerTimeZone } from '@/features/account/viewer-time-zone';
import { requireId } from '@/features/bookings/booking-queries';
import { hasConsent } from '@/features/consents/consent-queries';
import { redirect } from '@/i18n/navigation';
import { queryApi, type ApiResult } from '@/lib/api/api-client';
import { unwrap } from '@/lib/api/unwrap';
import { todayIn, type CalendarDateText } from '@/lib/time/calendar-date';

/**
 * Gate for every tracking page. Nothing is asked of the API before consent: without it, the
 * overview shows the consent form. Returns today's date where this person lives.
 */
export async function requireTracking(returnTo: string): Promise<{ today: CalendarDateText }> {
  await requireRole('client', returnTo);
  if (!(await hasConsent('self_tracking'))) {
    return redirect({ href: '/tracking', locale: await getLocale() });
  }
  return { today: todayIn(await getViewerTimeZone()) };
}

export async function findMood(
  from: CalendarDateText,
  to: CalendarDateText,
): Promise<ApiResult<MoodEntry[]>> {
  const result = await queryApi({
    method: 'GET',
    path: `/tracking/mood?${new URLSearchParams({ from, to }).toString()}`,
    responseSchema: moodEntryListSchema,
  });
  return result.ok ? { ok: true, data: result.data.items } : result;
}

export async function listMood(from: CalendarDateText, to: CalendarDateText): Promise<MoodEntry[]> {
  return unwrap(await findMood(from, to));
}

export type SummaryItem = PracticeSummary['items'][number];

export const findPracticeSummary = cache(async (): Promise<ApiResult<SummaryItem[]>> => {
  const result = await queryApi({
    method: 'GET',
    path: '/tracking/practices/summary',
    responseSchema: practiceSummarySchema,
  });
  return result.ok ? { ok: true, data: result.data.items } : result;
});

export const findPractices = cache(async (): Promise<ApiResult<Practice[]>> => {
  const result = await queryApi({
    method: 'GET',
    path: '/tracking/practices',
    responseSchema: practiceListSchema,
  });
  return result.ok ? { ok: true, data: result.data.items } : result;
});

export async function getPractice(practiceId: string): Promise<Practice> {
  const practice = unwrap(await findPractices()).find(({ id }) => id === practiceId);
  if (practice === undefined) {
    notFound();
  }
  return practice;
}

export async function listPracticeLogs(
  practiceId: string,
  cursor: string | undefined,
): Promise<PracticeLogList> {
  const query = new URLSearchParams(cursor === undefined ? {} : { cursor });
  return unwrap(
    await queryApi({
      method: 'GET',
      path: `/tracking/practices/${requireId(practiceId)}/logs?${query.toString()}`,
      responseSchema: practiceLogListSchema,
    }),
  );
}

export async function listJournal(cursor: string | undefined): Promise<JournalEntryList> {
  const query = new URLSearchParams(cursor === undefined ? {} : { cursor });
  return unwrap(
    await queryApi({
      method: 'GET',
      path: `/tracking/journal?${query.toString()}`,
      responseSchema: journalEntryListSchema,
    }),
  );
}

export const getJournalEntry = cache(async (entryId: string): Promise<JournalEntry> =>
  unwrap(
    await queryApi({
      method: 'GET',
      path: `/tracking/journal/${requireId(entryId)}`,
      responseSchema: journalEntrySchema,
    }),
  ),
);
