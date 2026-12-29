import { z } from 'zod';

const MINUTES_PER_HOUR = 60;
const MAX_WEEKLY_ENTRIES = 50;
const MAX_EXCEPTION_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

/** `HH:MM` on a 24-hour clock. `24:00` is midnight at the end of the day. */
const timeOfDaySchema = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/);

export const weeklyHoursEntrySchema = z
  .strictObject({
    /** ISO weekday: 1 is Monday, 7 is Sunday. */
    weekday: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
    ]),
    start: timeOfDaySchema,
    end: timeOfDaySchema,
  })
  .refine(({ start, end }) => minuteOfDay(start) < minuteOfDay(end), {
    message: 'Must end after it starts',
    path: ['end'],
  });

/** Body of `PUT`, and response of `GET` and `PUT /api/v1/practitioner/availability`. */
export const weeklyAvailabilitySchema = z.strictObject({
  weeklyHours: z.array(weeklyHoursEntrySchema).max(MAX_WEEKLY_ENTRIES),
});

export type WeeklyAvailability = z.infer<typeof weeklyAvailabilitySchema>;

const instantSchema = z.iso.datetime({ offset: true });

export const availabilityExceptionKindSchema = z.enum(['time_off', 'extra_hours']);

export const createAvailabilityExceptionRequestSchema = z
  .strictObject({
    kind: availabilityExceptionKindSchema,
    startsAt: instantSchema,
    endsAt: instantSchema,
  })
  .refine((range) => isRangeWithin(range, MAX_EXCEPTION_DAYS), {
    message: 'Must end after it starts, within a year',
    path: ['endsAt'],
  });

export type CreateAvailabilityExceptionRequest = z.infer<
  typeof createAvailabilityExceptionRequestSchema
>;

export const availabilityExceptionSchema = z.strictObject({
  id: z.uuid(),
  kind: availabilityExceptionKindSchema,
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
});

export type AvailabilityExceptionResponse = z.infer<typeof availabilityExceptionSchema>;

export const availabilityExceptionListSchema = z.strictObject({
  items: z.array(availabilityExceptionSchema),
});

export type AvailabilityExceptionList = z.infer<typeof availabilityExceptionListSchema>;

const MAX_SLOT_RANGE_DAYS = 31;

/** Query of the public slots endpoint. */
export const slotsQuerySchema = z
  .strictObject({ from: instantSchema, to: instantSchema })
  .refine(({ from, to }) => isRangeWithin({ startsAt: from, endsAt: to }, MAX_SLOT_RANGE_DAYS), {
    message: 'Must be after `from`, by at most 31 days',
    path: ['to'],
  });

export type SlotsQuery = z.infer<typeof slotsQuerySchema>;

export const slotsResponseSchema = z.strictObject({
  /** The practitioner's zone. Show times in the viewer's own zone, and say which. */
  timeZone: z.string(),
  slots: z.array(z.strictObject({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() })),
  /** How long before the start a client may still cancel for a full refund. */
  refundCutoffMinutes: z.number().int(),
});

export type SlotsResponse = z.infer<typeof slotsResponseSchema>;

/** Minutes from midnight for a valid `HH:MM`. */
export function minuteOfDay(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

export function timeOfDay(minute: number): string {
  const hours = String(Math.floor(minute / MINUTES_PER_HOUR)).padStart(2, '0');
  return `${hours}:${String(minute % MINUTES_PER_HOUR).padStart(2, '0')}`;
}

function isRangeWithin(range: { startsAt: string; endsAt: string }, maxDays: number): boolean {
  const lengthMs = Date.parse(range.endsAt) - Date.parse(range.startsAt);
  return lengthMs > 0 && lengthMs <= maxDays * DAY_MS;
}
