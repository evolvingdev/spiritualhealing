'use server';

import {
  calendarDateSchema,
  createPracticeLogRequestSchema,
  journalEntrySchema,
  moodCheckinSchema,
  moodEntrySchema,
  practiceLogSchema,
  practiceSchema,
  saveJournalEntryRequestSchema,
  savePracticeRequestSchema,
} from '@spiritualhealing/shared';
import { refresh } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { commandApi, queryApi, type ApiFailure, type ApiResult } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { parseFields, readTextFields, readTextList } from '@/lib/forms/form-data';
import { splitList } from '@/lib/forms/split-list';
import { forgetVisitedPages } from '@/lib/forget-visited-pages';
import { optionalNumber, optionalText, requiredNumber } from './form-values';

/**
 * What people write about themselves. These actions never send it back or put it in an address,
 * and never log it; a failed save leaves it in the form, where it was typed.
 */
const idSchema = z.uuid();

/** The API judges "today" by the person's own time zone, and refuses later dates. */
function failure(result: ApiFailure): ActionState<never> {
  return result.code === 'validation_error'
    ? actionError('validation_error', { fieldErrors: { date: 'invalidPastDate' } })
    : actionError(errorKeyForApiFailure(result));
}

async function finish(
  result: ApiResult<unknown>,
  pathname: string,
  query: Readonly<Record<string, string>> & { readonly notice: string },
) {
  if (!result.ok) {
    return failure(result);
  }
  forgetVisitedPages();
  return redirect({ href: { pathname, query: { ...query } }, locale: await getLocale() });
}

/* Mood */

export async function saveMood(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const fields = readTextFields(formData);
  const parsed = parseFields(
    moodCheckinSchema.extend({ date: calendarDateSchema }),
    {
      date: fields.date,
      mood: requiredNumber(fields.mood),
      energy: requiredNumber(fields.energy),
      stress: requiredNumber(fields.stress),
      sleepHours: requiredNumber(fields.sleepHours),
      activities: splitList(fields.activities ?? ''),
      notes: optionalText(fields.notes),
    },
    { activities: 'invalidActivities', date: 'invalidPastDate' },
  );
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const { date, ...checkin } = parsed.data;
  const result = await queryApi({
    method: 'PUT',
    path: `/tracking/mood/${date}`,
    body: checkin,
    responseSchema: moodEntrySchema,
  });
  return finish(result, '/tracking/mood', { date, notice: 'moodSaved' });
}

export async function deleteMood(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const date = calendarDateSchema.safeParse(readTextFields(formData).date);
  return date.success
    ? finish(
        await commandApi({ method: 'DELETE', path: `/tracking/mood/${date.data}` }),
        '/tracking/mood',
        { notice: 'deleted' },
      )
    : actionError('internal_error');
}

/* Practices */

export async function savePractice(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const fields = readTextFields(formData);
  const parsed = parseFields(savePracticeRequestSchema, {
    name: fields.name,
    type: fields.type,
    targetMinutes: requiredNumber(fields.targetMinutes),
    frequency: fields.frequency,
    description: optionalText(fields.description),
    // Only the edit form has this box; a new practice is always active.
    isActive: fields.practiceId === undefined || fields.isActive === 'on',
  });
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const practiceId = idSchema.optional().parse(fields.practiceId);
  const request = { body: parsed.data, responseSchema: practiceSchema };
  return practiceId === undefined
    ? finish(
        await queryApi({ method: 'POST', path: '/tracking/practices', ...request }),
        '/tracking/practices',
        { notice: 'practiceSaved' },
      )
    : finish(
        await queryApi({ method: 'PUT', path: `/tracking/practices/${practiceId}`, ...request }),
        `/tracking/practices/${practiceId}`,
        { notice: 'practiceSaved' },
      );
}

export async function deletePractice(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const id = idSchema.safeParse(readTextFields(formData).practiceId);
  return id.success
    ? finish(
        await commandApi({ method: 'DELETE', path: `/tracking/practices/${id.data}` }),
        '/tracking/practices',
        { notice: 'deleted' },
      )
    : actionError('internal_error');
}

export async function logPractice(
  _previous: ActionState<'logged'>,
  formData: FormData,
): Promise<ActionState<'logged'>> {
  const fields = readTextFields(formData);
  const practiceId = idSchema.safeParse(fields.practiceId);
  if (!practiceId.success) {
    return actionError('internal_error');
  }
  const parsed = parseFields(
    createPracticeLogRequestSchema,
    {
      date: fields.date,
      durationMinutes: requiredNumber(fields.durationMinutes),
      mood: optionalText(fields.mood),
      clarity: optionalNumber(fields.clarity),
      peace: optionalNumber(fields.peace),
      gratitude: optionalNumber(fields.gratitude),
      insights: optionalText(fields.insights),
      challenges: optionalText(fields.challenges),
      notes: optionalText(fields.notes),
    },
    { date: 'invalidPastDate' },
  );
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const result = await queryApi({
    method: 'POST',
    path: `/tracking/practices/${practiceId.data}/logs`,
    body: parsed.data,
    responseSchema: practiceLogSchema,
  });
  if (!result.ok) {
    return failure(result);
  }
  refresh();
  return { status: 'success', message: 'logged' };
}

const logReferenceSchema = z.object({ practiceId: idSchema, logId: idSchema });

export async function deletePracticeLog(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const parsed = logReferenceSchema.safeParse(readTextFields(formData));
  if (!parsed.success) {
    return actionError('internal_error');
  }
  const { practiceId, logId } = parsed.data;
  return finish(
    await commandApi({
      method: 'DELETE',
      path: `/tracking/practices/${practiceId}/logs/${logId}`,
    }),
    `/tracking/practices/${practiceId}`,
    { notice: 'deleted' },
  );
}

/* Journal */

export async function saveJournalEntry(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const fields = readTextFields(formData);
  const common = {
    mood: optionalText(fields.mood),
    reflection: optionalText(fields.reflection),
  };
  const parsed = saveJournalEntryRequestSchema.safeParse({
    date: fields.date,
    entry:
      fields.kind === 'gratitude'
        ? {
            kind: 'gratitude',
            items: readTextList(formData, 'items').filter((item) => item.trim() !== ''),
            ...common,
          }
        : { kind: 'free_text', text: fields.text, ...common },
  });
  if (!parsed.success) {
    // The only fields that can be wrong here are the date and the text itself.
    const isDateWrong = parsed.error.issues.some(({ path }) => path[0] === 'date');
    return actionError('validation_error', {
      fieldErrors: isDateWrong ? { date: 'invalidPastDate' } : { content: 'emptyEntry' },
    });
  }
  const entryId = idSchema.optional().parse(fields.entryId);
  const request = { body: parsed.data, responseSchema: journalEntrySchema };
  const result = await (entryId === undefined
    ? queryApi({ method: 'POST', path: '/tracking/journal', ...request })
    : queryApi({ method: 'PUT', path: `/tracking/journal/${entryId}`, ...request }));
  return result.ok
    ? finish(result, `/tracking/journal/${result.data.id}`, { notice: 'entrySaved' })
    : failure(result);
}

export async function deleteJournalEntry(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const id = idSchema.safeParse(readTextFields(formData).entryId);
  return id.success
    ? finish(
        await commandApi({ method: 'DELETE', path: `/tracking/journal/${id.data}` }),
        '/tracking/journal',
        { notice: 'deleted' },
      )
    : actionError('internal_error');
}
