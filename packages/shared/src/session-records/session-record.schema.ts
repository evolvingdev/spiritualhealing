import { z } from 'zod';
import { multiLineText } from '../practitioners/practitioner-profile.schema.js';

const INTAKE_MAX_LENGTH = 4000;
const NOTES_MAX_LENGTH = 10_000;

/** Body of `PUT /api/v1/bookings/:id/intake`. Plain text: render it as text, never as HTML. */
export const saveIntakeRequestSchema = z.strictObject({
  content: multiLineText(INTAKE_MAX_LENGTH).min(1),
});

/** Body of `PUT /api/v1/practitioner/bookings/:id/notes`. Plain text. */
export const saveNotesRequestSchema = z.strictObject({
  content: multiLineText(NOTES_MAX_LENGTH).min(1),
});

export type SaveSessionRecordRequest = z.infer<typeof saveNotesRequestSchema>;

/** An intake or a set of notes. `content` is null when nothing has been written. */
export const sessionRecordSchema = z.strictObject({
  content: z.string().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});

export type SessionRecord = z.infer<typeof sessionRecordSchema>;
