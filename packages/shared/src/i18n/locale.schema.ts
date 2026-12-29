import { z } from 'zod';
import { SUPPORTED_LOCALES } from './supported-locales.js';

export const localeSchema = z.enum(SUPPORTED_LOCALES);

export type LocaleDto = z.infer<typeof localeSchema>;
