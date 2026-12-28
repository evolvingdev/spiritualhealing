import { z } from 'zod';
import { pageSizeSchema } from '../pagination/cursor-page.schema.js';
import { multiLineText, singleLineText } from '../practitioners/practitioner-profile.schema.js';

/*
 * Self-tracking contracts. All content is special-category: it belongs in request and response
 * bodies only. Free text is plain text: render it as text, never as HTML.
 */

const MAX_RANGE_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;
const CURSOR_MAX_LENGTH = 200;
const NOTE_MAX_LENGTH = 2000;
const JOURNAL_MAX_LENGTH = 10_000;

/** A day on the user's own calendar. */
export const calendarDateSchema = z.iso.date();

const scoreSchema = z.number().int().min(1).max(10);
const noteSchema = multiLineText(NOTE_MAX_LENGTH);
const optionalNote = noteSchema.min(1).nullable();

/* Mood */

/** Body of `PUT /api/v1/tracking/mood/:date`, and what is stored, encrypted. */
export const moodCheckinSchema = z.strictObject({
  mood: scoreSchema,
  energy: scoreSchema,
  stress: scoreSchema,
  sleepHours: z.number().min(0).max(24).multipleOf(0.5),
  activities: z.array(singleLineText(40)).max(20),
  notes: optionalNote,
});

export type MoodCheckin = z.infer<typeof moodCheckinSchema>;

export const moodRangeQuerySchema = z
  .strictObject({ from: calendarDateSchema, to: calendarDateSchema })
  .refine(
    ({ from, to }) => {
      const days = (Date.parse(to) - Date.parse(from)) / DAY_MS;
      return days >= 0 && days < MAX_RANGE_DAYS;
    },
    { message: 'Must not be before `from`, and cover at most 31 days', path: ['to'] },
  );

export type MoodRangeQuery = z.infer<typeof moodRangeQuerySchema>;

export const moodEntrySchema = z.strictObject({
  date: calendarDateSchema,
  ...moodCheckinSchema.shape,
});

export type MoodEntry = z.infer<typeof moodEntrySchema>;

export const moodEntryListSchema = z.strictObject({ items: z.array(moodEntrySchema) });

export type MoodEntryList = z.infer<typeof moodEntryListSchema>;

/* Practices */

const practiceTypeSchema = z.enum([
  'meditation',
  'prayer',
  'chanting',
  'breathwork',
  'yoga',
  'journaling',
  'nature',
  'service',
  'other',
]);
const practiceFrequencySchema = z.enum(['daily', 'weekly']);

/** What is stored about a practice, encrypted. */
export const practiceContentSchema = z.strictObject({
  name: singleLineText(80),
  type: practiceTypeSchema,
  /** How long a session is meant to last. */
  targetMinutes: z.number().int().min(1).max(1440),
  frequency: practiceFrequencySchema,
  description: optionalNote,
});

export type PracticeContent = z.infer<typeof practiceContentSchema>;

/** Body of `POST` and `PUT /api/v1/tracking/practices`: the whole practice, every time. */
export const savePracticeRequestSchema = z.strictObject({
  ...practiceContentSchema.shape,
  isActive: z.boolean().default(true),
});

export type SavePracticeRequest = z.infer<typeof savePracticeRequestSchema>;

export const practiceSchema = z.strictObject({
  id: z.uuid(),
  ...practiceContentSchema.shape,
  isActive: z.boolean(),
});

export type Practice = z.infer<typeof practiceSchema>;

export const practiceListSchema = z.strictObject({ items: z.array(practiceSchema) });

export type PracticeList = z.infer<typeof practiceListSchema>;

/** What is stored about one session of a practice, encrypted. */
export const practiceLogContentSchema = z.strictObject({
  mood: z.enum(['excellent', 'good', 'fair', 'poor']).nullable(),
  clarity: scoreSchema.nullable(),
  peace: scoreSchema.nullable(),
  gratitude: scoreSchema.nullable(),
  insights: optionalNote,
  challenges: optionalNote,
  notes: optionalNote,
});

export type PracticeLogContent = z.infer<typeof practiceLogContentSchema>;

const practiceLogShape = {
  date: calendarDateSchema,
  durationMinutes: z.number().int().min(1).max(1440),
  ...practiceLogContentSchema.shape,
};

export const createPracticeLogRequestSchema = z.strictObject(practiceLogShape);

export type CreatePracticeLogRequest = z.infer<typeof createPracticeLogRequestSchema>;

export const practiceLogSchema = z.strictObject({ id: z.uuid(), ...practiceLogShape });

export type PracticeLog = z.infer<typeof practiceLogSchema>;

export const practiceLogListSchema = z.strictObject({
  items: z.array(practiceLogSchema),
  nextCursor: z.string().nullable(),
});

export type PracticeLogList = z.infer<typeof practiceLogListSchema>;

/** Streaks are in days or weeks, depending on the practice, and look back two years. */
export const practiceSummarySchema = z.strictObject({
  items: z.array(
    z.strictObject({
      practiceId: z.uuid(),
      frequency: practiceFrequencySchema,
      currentStreak: z.number().int(),
      longestStreak: z.number().int(),
      totalSessions: z.number().int(),
      totalMinutes: z.number().int(),
      lastPracticedOn: calendarDateSchema.nullable(),
    }),
  ),
});

export type PracticeSummary = z.infer<typeof practiceSummarySchema>;

/* Journal */

const journalCommonShape = {
  mood: singleLineText(40).nullable(),
  reflection: optionalNote,
};

/** What is stored about a journal entry, encrypted. */
export const journalContentSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('free_text'),
    text: multiLineText(JOURNAL_MAX_LENGTH).min(1),
    ...journalCommonShape,
  }),
  z.strictObject({
    kind: z.literal('gratitude'),
    items: z.array(singleLineText(300)).min(1).max(10),
    ...journalCommonShape,
  }),
]);

export type JournalContent = z.infer<typeof journalContentSchema>;

/** Body of `POST` and `PUT /api/v1/tracking/journal`: the whole entry, every time. */
export const saveJournalEntryRequestSchema = z.strictObject({
  date: calendarDateSchema,
  entry: journalContentSchema,
});

export type SaveJournalEntryRequest = z.infer<typeof saveJournalEntryRequestSchema>;

export const journalEntrySchema = z.strictObject({
  id: z.uuid(),
  date: calendarDateSchema,
  entry: journalContentSchema,
  updatedAt: z.iso.datetime(),
});

export type JournalEntry = z.infer<typeof journalEntrySchema>;

export const journalEntryListSchema = z.strictObject({
  items: z.array(journalEntrySchema),
  nextCursor: z.string().nullable(),
});

export type JournalEntryList = z.infer<typeof journalEntryListSchema>;

/** Latest first. `cursor` is the previous page's `nextCursor`. */
export const trackingPageQuerySchema = z.strictObject({
  cursor: z.string().max(CURSOR_MAX_LENGTH).optional(),
  limit: pageSizeSchema,
});

export type TrackingPageQuery = z.infer<typeof trackingPageQuerySchema>;
