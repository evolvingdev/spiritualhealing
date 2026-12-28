import { z } from 'zod';
import { pageSizeSchema } from '../pagination/cursor-page.schema.js';
import { sessionLanguageSchema } from './practitioner-profile.schema.js';
import { publicServiceSchema } from './practitioner-service.schema.js';

const SLUG_MAX_LENGTH = 64;

export const practitionerSlugSchema = z
  .string()
  .max(SLUG_MAX_LENGTH)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Query of `GET /api/v1/practitioners`. `cursor` is the previous page's `nextCursor`. */
export const practitionerListQuerySchema = z.strictObject({
  cursor: practitionerSlugSchema.optional(),
  limit: pageSizeSchema,
});

export type PractitionerListQuery = z.infer<typeof practitionerListQuerySchema>;

const summaryShape = {
  slug: z.string(),
  displayName: z.string(),
  headline: z.string(),
  languages: z.array(sessionLanguageSchema),
  specialities: z.array(z.string()),
};

export const practitionerListResponseSchema = z.strictObject({
  items: z.array(z.strictObject(summaryShape)),
  /** Null on the last page. */
  nextCursor: z.string().nullable(),
});

export type PractitionerListResponse = z.infer<typeof practitionerListResponseSchema>;

export const publicPractitionerSchema = z.strictObject({
  ...summaryShape,
  bio: z.string(),
  timeZone: z.string(),
});

export type PublicPractitioner = z.infer<typeof publicPractitionerSchema>;

export const publicServiceListSchema = z.strictObject({ items: z.array(publicServiceSchema) });

export type PublicServiceList = z.infer<typeof publicServiceListSchema>;

/** Response of an admin suspending or reinstating a practitioner. */
export const practitionerModerationResponseSchema = z.strictObject({
  userId: z.uuid(),
  isSuspended: z.boolean(),
});

export type PractitionerModerationResponse = z.infer<typeof practitionerModerationResponseSchema>;
