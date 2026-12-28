import { z } from 'zod';

/** ADR 0015: English and Hindi (India) at launch. */
export const SUPPORTED_LOCALES = ['en-IN', 'hi-IN'] as const;

export const localeSchema = z.enum(SUPPORTED_LOCALES);

export type LocaleDto = z.infer<typeof localeSchema>;
