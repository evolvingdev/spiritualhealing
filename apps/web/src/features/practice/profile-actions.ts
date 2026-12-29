'use server';

import {
  practitionerProfileResponseSchema,
  savePractitionerProfileRequestSchema,
} from '@spiritualhealing/shared';
import { refresh } from 'next/cache';
import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { queryApi } from '@/lib/api/api-client';
import { actionError, errorKeyForApiFailure, type ActionState } from '@/lib/forms/action-state';
import { parseFields, readTextFields, readTextList } from '@/lib/forms/form-data';
import { splitList } from '@/lib/forms/split-list';

/** Creates or replaces the whole profile, then returns to the overview for the next step. */
export async function savePracticeProfile(
  _previous: ActionState<never>,
  formData: FormData,
): Promise<ActionState<never>> {
  const fields = readTextFields(formData);
  const parsed = parseFields(
    savePractitionerProfileRequestSchema,
    {
      displayName: fields.displayName,
      headline: fields.headline,
      bio: fields.bio,
      languages: readTextList(formData, 'languages'),
      specialities: splitList(fields.specialities ?? ''),
      timeZone: fields.timeZone,
      meetingUrl: fields.meetingUrl?.trim() === '' ? null : (fields.meetingUrl?.trim() ?? null),
    },
    { meetingUrl: 'invalidMeetingUrl', specialities: 'invalidSpecialities' },
  );
  if (!parsed.success) {
    return actionError('validation_error', { fieldErrors: parsed.fieldErrors });
  }
  const result = await queryApi({
    method: 'PUT',
    path: '/practitioner/profile',
    body: parsed.data,
    responseSchema: practitionerProfileResponseSchema,
  });
  if (!result.ok) {
    return actionError(
      result.code === 'practitioner_profile_incomplete'
        ? 'published_needs_meeting_link'
        : errorKeyForApiFailure(result),
    );
  }
  return redirect({
    href: { pathname: '/practice', query: { notice: 'profileSaved' } },
    locale: await getLocale(),
  });
}

async function setVisibility(
  change: 'publish' | 'unpublish',
): Promise<ActionState<'published' | 'unpublished'>> {
  const result = await queryApi({
    method: 'POST',
    path: `/practitioner/profile/${change}`,
    responseSchema: practitionerProfileResponseSchema,
  });
  if (!result.ok) {
    return actionError(errorKeyForApiFailure(result));
  }
  refresh();
  return { status: 'success', message: change === 'publish' ? 'published' : 'unpublished' };
}

export async function publishPractice(): Promise<ActionState<'published' | 'unpublished'>> {
  return setVisibility('publish');
}

export async function unpublishPractice(): Promise<ActionState<'published' | 'unpublished'>> {
  return setVisibility('unpublish');
}
