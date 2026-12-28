import { z } from 'zod';
import { multiLineText, singleLineText } from './practitioner-profile.schema.js';

const TITLE_MAX_LENGTH = 100;
const DESCRIPTION_MAX_LENGTH = 2000;
/** Rs 1, the least Razorpay accepts, to Rs 1,00,000. */
const MIN_PRICE_PAISE = 100;
const MAX_PRICE_PAISE = 10_000_000;

const serviceFields = {
  title: singleLineText(TITLE_MAX_LENGTH),
  description: multiLineText(DESCRIPTION_MAX_LENGTH),
  durationMinutes: z.number().int().min(15).max(180).multipleOf(5),
  /** Kept free after each session. */
  bufferMinutes: z.number().int().min(0).max(60).multipleOf(5),
  /** In paise. */
  priceMinor: z.number().int().min(MIN_PRICE_PAISE).max(MAX_PRICE_PAISE),
};

export const createServiceRequestSchema = z.strictObject(serviceFields);

export type CreateServiceRequest = z.infer<typeof createServiceRequestSchema>;

/** Only the fields to change, at least one. Existing bookings keep the terms they were made on. */
export const updateServiceRequestSchema = z
  .strictObject({ ...serviceFields, isActive: z.boolean() })
  .partial()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

export type UpdateServiceRequest = z.infer<typeof updateServiceRequestSchema>;

const publicServiceShape = {
  id: z.uuid(),
  title: z.string(),
  description: z.string(),
  durationMinutes: z.number().int(),
  priceMinor: z.number().int(),
  currency: z.literal('INR'),
};

/** What clients see. */
export const publicServiceSchema = z.strictObject(publicServiceShape);

/** The practitioner's own view, including services they have switched off. */
export const practitionerServiceSchema = z.strictObject({
  ...publicServiceShape,
  bufferMinutes: z.number().int(),
  isActive: z.boolean(),
});

export type PractitionerServiceResponse = z.infer<typeof practitionerServiceSchema>;

export const practitionerServiceListSchema = z.strictObject({
  items: z.array(practitionerServiceSchema),
});

export type PractitionerServiceList = z.infer<typeof practitionerServiceListSchema>;
