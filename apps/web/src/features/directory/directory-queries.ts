import {
  practitionerListResponseSchema,
  practitionerSlugSchema,
  publicPractitionerSchema,
  publicServiceListSchema,
  slotsResponseSchema,
  type PractitionerListResponse,
  type PublicPractitioner,
  type PublicServiceList,
  type SlotsResponse,
} from '@spiritualhealing/shared';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { queryPublicApi, type ApiResult } from '@/lib/api/api-client';
import { unwrap } from '@/lib/api/unwrap';

type PublicService = PublicServiceList['items'][number];

/** An address typed or shared by anyone: nothing is asked of the API unless it can exist. */
function pathOf(slug: string): string {
  const parsed = practitionerSlugSchema.safeParse(slug);
  if (!parsed.success) {
    notFound();
  }
  return `/practitioners/${parsed.data}`;
}

export function listPractitioners(options: {
  readonly cursor?: string | undefined;
  readonly limit?: number;
}): Promise<ApiResult<PractitionerListResponse>> {
  const query = new URLSearchParams();
  if (options.cursor !== undefined) {
    query.set('cursor', options.cursor);
  }
  if (options.limit !== undefined) {
    query.set('limit', String(options.limit));
  }
  return queryPublicApi({
    path: `/practitioners?${query.toString()}`,
    responseSchema: practitionerListResponseSchema,
  });
}

export const getPractitioner = cache(async (slug: string): Promise<PublicPractitioner> =>
  unwrap(await queryPublicApi({ path: pathOf(slug), responseSchema: publicPractitionerSchema })),
);

export const listServices = cache(async (slug: string): Promise<PublicService[]> => {
  const { items } = unwrap(
    await queryPublicApi({
      path: `${pathOf(slug)}/services`,
      responseSchema: publicServiceListSchema,
    }),
  );
  return items;
});

export async function getService(slug: string, serviceId: string): Promise<PublicService> {
  const service = (await listServices(slug)).find(({ id }) => id === serviceId);
  if (service === undefined) {
    notFound();
  }
  return service;
}

/** Free start times within `range`. A failure is returned, since some pages can do without. */
export function listSlots(
  slug: string,
  serviceId: string,
  range: { readonly startsAt: Date; readonly endsAt: Date },
): Promise<ApiResult<SlotsResponse>> {
  const query = new URLSearchParams({
    from: range.startsAt.toISOString(),
    to: range.endsAt.toISOString(),
  });
  return queryPublicApi({
    path: `${pathOf(slug)}/services/${z.uuid().parse(serviceId)}/slots?${query.toString()}`,
    responseSchema: slotsResponseSchema,
  });
}
