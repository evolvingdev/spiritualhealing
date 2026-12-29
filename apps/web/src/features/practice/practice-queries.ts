import {
  availabilityExceptionListSchema,
  practitionerProfileResponseSchema,
  practitionerServiceListSchema,
  weeklyAvailabilitySchema,
  type AvailabilityExceptionResponse,
  type PractitionerProfileResponse,
  type PractitionerServiceResponse,
  type WeeklyAvailability,
} from '@spiritualhealing/shared';
import { getLocale } from 'next-intl/server';
import { cache } from 'react';
import { redirect } from '@/i18n/navigation';
import { queryApi } from '@/lib/api/api-client';
import { unwrap } from '@/lib/api/unwrap';

/** The practitioner's own profile. Null until they have created one. */
export const findPracticeProfile = cache(async (): Promise<PractitionerProfileResponse | null> => {
  const result = await queryApi({
    method: 'GET',
    path: '/practitioner/profile',
    responseSchema: practitionerProfileResponseSchema,
  });
  return !result.ok && result.code === 'not_found' ? null : unwrap(result);
});

/** For pages that build on the profile: without one, sends the practitioner to create it. */
export async function requirePracticeProfile(): Promise<PractitionerProfileResponse> {
  return (
    (await findPracticeProfile()) ??
    redirect({ href: '/practice/profile', locale: await getLocale() })
  );
}

export const listPracticeServices = cache(async (): Promise<PractitionerServiceResponse[]> => {
  const { items } = unwrap(
    await queryApi({
      method: 'GET',
      path: '/practitioner/services',
      responseSchema: practitionerServiceListSchema,
    }),
  );
  return items;
});

export async function getWeeklyHours(): Promise<WeeklyAvailability['weeklyHours']> {
  const { weeklyHours } = unwrap(
    await queryApi({
      method: 'GET',
      path: '/practitioner/availability',
      responseSchema: weeklyAvailabilitySchema,
    }),
  );
  return weeklyHours;
}

export async function listAvailabilityExceptions(): Promise<AvailabilityExceptionResponse[]> {
  const { items } = unwrap(
    await queryApi({
      method: 'GET',
      path: '/practitioner/availability/exceptions',
      responseSchema: availabilityExceptionListSchema,
    }),
  );
  return items;
}
