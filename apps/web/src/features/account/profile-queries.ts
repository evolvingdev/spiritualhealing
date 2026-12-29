import { profileResponseSchema, type ProfileResponse } from '@spiritualhealing/shared';
import { cache } from 'react';
import { queryApi, type ApiResult } from '@/lib/api/api-client';

/** The caller's name, time zone and language. Deduplicated per request, never cached across. */
export const getProfile = cache((): Promise<ApiResult<ProfileResponse>> =>
  queryApi({ method: 'GET', path: '/me/profile', responseSchema: profileResponseSchema }),
);
