import { z } from 'zod';
import { localeSchema } from '../i18n/locale.schema.js';

export const DISPLAY_NAME_MAX_LENGTH = 80;
export const TIME_ZONE_MAX_LENGTH = 64;

/**
 * Letters, combining marks and digits of any script, plus the punctuation real names use. The
 * joiners (U+200C, U+200D) are needed to spell some Indic names. An allowlist, because names are
 * shown to other people and used in emails: no markup, line breaks or links.
 */
const DISPLAY_NAME_PATTERN = /^(?=.*\p{L})(?:[\p{L}\p{M}\p{N} .,'’()-]|\u200C|\u200D)+$/u;

/** A named IANA zone. Fixed offsets such as `+05:30` are refused: they cannot follow DST. */
const TIME_ZONE_NAME_PATTERN = /^(UTC|[A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2})$/;

/** Many browsers still report India's zone under its old name. */
export const RENAMED_TIME_ZONES: ReadonlyMap<string, string> = new Map([
  ['Asia/Calcutta', 'Asia/Kolkata'],
]);

export const displayNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(DISPLAY_NAME_MAX_LENGTH)
  .regex(DISPLAY_NAME_PATTERN);

export const timeZoneSchema = z
  .string()
  .max(TIME_ZONE_MAX_LENGTH)
  .regex(TIME_ZONE_NAME_PATTERN)
  .refine(isKnownTimeZone, { message: 'Unknown time zone' })
  .transform((timeZone) => RENAMED_TIME_ZONES.get(timeZone) ?? timeZone);

/** Response of `GET` and `PATCH /api/v1/me/profile`. A field is null until the user provides it. */
export const profileResponseSchema = z.strictObject({
  displayName: z.string().nullable(),
  timeZone: z.string().nullable(),
  locale: localeSchema.nullable(),
});

export type ProfileResponse = z.infer<typeof profileResponseSchema>;

/** Body of `PATCH /api/v1/me/profile`: only the fields to change, at least one. */
export const updateProfileRequestSchema = z
  .strictObject({
    displayName: displayNameSchema.optional(),
    timeZone: timeZoneSchema.optional(),
    locale: localeSchema.optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;

function isKnownTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    // Intl signals an unknown zone by throwing a RangeError; that is the answer, not a failure.
    return false;
  }
}
