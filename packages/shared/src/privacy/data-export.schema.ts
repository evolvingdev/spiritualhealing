import { z } from 'zod';

const MAX_EXPORT_PAGE_SIZE = 50;

/** What a person can download about themselves, one section at a time. */
export const EXPORT_SECTIONS = [
  'account',
  'practitioner',
  'bookings',
  'intakes',
  'mood',
  'practices',
  'practice_logs',
  'journal',
] as const;

export const exportSectionSchema = z.enum(EXPORT_SECTIONS);

export type ExportSection = z.infer<typeof exportSectionSchema>;

/** `cursor` is the previous page's `nextCursor`: a record's ID, or a date for mood. */
export const exportPageQuerySchema = z.strictObject({
  cursor: z.union([z.uuid(), z.iso.date()]).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_EXPORT_PAGE_SIZE).default(MAX_EXPORT_PAGE_SIZE),
});

export type ExportPageQuery = z.infer<typeof exportPageQuerySchema>;

/** Records are plain JSON, meant to be saved as a file rather than processed. */
export const exportPageSchema = z.strictObject({
  section: exportSectionSchema,
  items: z.array(z.record(z.string(), z.json())),
  nextCursor: z.string().nullable(),
});

export type ExportPage = z.infer<typeof exportPageSchema>;
