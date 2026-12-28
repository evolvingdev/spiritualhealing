import { z } from 'zod';
import { policyVersionSchema } from '../policies/policy.schema.js';

/**
 * Uses of special-category data that need their own, separate, revocable consent (ADR 0016):
 * - `session_records`: sharing intake answers with the booked practitioner, who may keep notes;
 * - `self_tracking`: storing the journal, mood check-ins and practice logs.
 */
export const CONSENT_PURPOSES = ['session_records', 'self_tracking'] as const;

export const consentPurposeSchema = z.enum(CONSENT_PURPOSES);

export type ConsentPurposeDto = z.infer<typeof consentPurposeSchema>;

/** The wording in force. Changing it here asks everyone for consent again. */
export const CURRENT_CONSENT_VERSIONS: Readonly<Record<ConsentPurposeDto, string>> = {
  session_records: '2026-12-29',
  self_tracking: '2026-12-29',
};

/** Body of `PUT /api/v1/me/consents/:purpose`: the version of the text the user was shown. */
export const grantConsentRequestSchema = z.strictObject({ version: policyVersionSchema });

export type GrantConsentRequest = z.infer<typeof grantConsentRequestSchema>;

export const consentSchema = z.strictObject({
  purpose: consentPurposeSchema,
  /** True only for the wording in force. */
  isGranted: z.boolean(),
  currentVersion: policyVersionSchema,
  /** The last decision; null when the user was never asked. */
  decidedAt: z.iso.datetime().nullable(),
});

export type ConsentResponse = z.infer<typeof consentSchema>;

export const consentListSchema = z.strictObject({ items: z.array(consentSchema) });

export type ConsentList = z.infer<typeof consentListSchema>;
