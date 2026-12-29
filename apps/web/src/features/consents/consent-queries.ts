import {
  consentListSchema,
  type ConsentPurposeDto,
  type ConsentResponse,
} from '@spiritualhealing/shared';
import { cache } from 'react';
import { queryApi } from '@/lib/api/api-client';
import { unwrap } from '@/lib/api/unwrap';

export const listConsents = cache(async (): Promise<ConsentResponse[]> => {
  const { items } = unwrap(
    await queryApi({
      method: 'GET',
      path: '/me/consents',
      responseSchema: consentListSchema,
    }),
  );
  return items;
});

/** Only for deciding what to show. The API refuses to store anything without consent. */
export async function hasConsent(purpose: ConsentPurposeDto): Promise<boolean> {
  return (await listConsents()).some((consent) => consent.purpose === purpose && consent.isGranted);
}
