import { z } from 'zod';
import { displayNameSchema, timeZoneSchema } from '../accounts/profile.schema.js';

/** Languages a session can be held in (BCP 47). */
export const SESSION_LANGUAGES = [
  'en',
  'hi',
  'as',
  'bn',
  'gu',
  'kn',
  'ml',
  'mr',
  'or',
  'pa',
  'ta',
  'te',
  'ur',
] as const;

const HEADLINE_MAX_LENGTH = 120;
const BIO_MAX_LENGTH = 4000;
const SPECIALITY_MAX_LENGTH = 40;
const MAX_SPECIALITIES = 10;
const MEETING_URL_MAX_LENGTH = 500;

/** Control characters other than the line breaks a longer text may contain. */
const SINGLE_LINE_PATTERN = /^\P{Cc}*$/u;
const MULTI_LINE_PATTERN = /^(?:\P{Cc}|\n|\r)*$/u;

export const singleLineText = (maxLength: number) =>
  z.string().trim().min(1).max(maxLength).regex(SINGLE_LINE_PATTERN);

/** Plain text: clients must render it as text, never as HTML. */
export const multiLineText = (maxLength: number) =>
  z.string().trim().max(maxLength).regex(MULTI_LINE_PATTERN);

/**
 * Only known meeting providers, so a compromised profile cannot send clients to any site. The
 * pattern also refuses credentials and ports before the host is even looked at.
 */
export const meetingUrlSchema = z
  .url({
    protocol: /^https$/,
    hostname:
      /^(meet\.google\.com|([a-z0-9-]+\.)?zoom\.us|teams\.microsoft\.com|teams\.live\.com)$/,
  })
  .max(MEETING_URL_MAX_LENGTH)
  .regex(/^https:\/\/[a-z0-9.-]+\/[^\s\\]+$/i);

export const sessionLanguageSchema = z.enum(SESSION_LANGUAGES);

export const publicationRequirementSchema = z.enum(['meeting_url', 'service', 'availability']);

/** Body of `PUT /api/v1/practitioner/profile`. The whole profile, every time. */
export const savePractitionerProfileRequestSchema = z.strictObject({
  displayName: displayNameSchema,
  headline: singleLineText(HEADLINE_MAX_LENGTH),
  bio: multiLineText(BIO_MAX_LENGTH).min(1),
  languages: z.array(sessionLanguageSchema).min(1).refine(hasNoDuplicates, 'Must be unique'),
  specialities: z
    .array(singleLineText(SPECIALITY_MAX_LENGTH))
    .max(MAX_SPECIALITIES)
    .refine(hasNoDuplicates, 'Must be unique'),
  timeZone: timeZoneSchema,
  meetingUrl: meetingUrlSchema.nullable(),
});

export type SavePractitionerProfileRequest = z.infer<typeof savePractitionerProfileRequestSchema>;

/** The practitioner's own view of their profile. */
export const practitionerProfileResponseSchema = z.strictObject({
  slug: z.string(),
  displayName: z.string(),
  headline: z.string(),
  bio: z.string(),
  languages: z.array(sessionLanguageSchema),
  specialities: z.array(z.string()),
  timeZone: z.string(),
  meetingUrl: z.string().nullable(),
  status: z.enum(['draft', 'published']),
  /** Hidden by an admin, whatever the status. */
  isSuspended: z.boolean(),
  /** What is still needed before the profile can be published. */
  missingForPublication: z.array(publicationRequirementSchema),
});

export type PractitionerProfileResponse = z.infer<typeof practitionerProfileResponseSchema>;

function hasNoDuplicates(values: readonly string[]): boolean {
  return new Set(values.map((value) => value.toLowerCase())).size === values.length;
}
