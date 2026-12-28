import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { appSchema } from './app-schema.js';
import { practitionerProfiles } from './practitioner-profiles.js';

export type AvailabilityExceptionKind = 'time_off' | 'extra_hours';

/**
 * Hours repeated every week, in wall-clock minutes of the practitioner's time zone. Replaced as a
 * whole, so there is no `updated_at`. The API rejects overlaps. Classification: public.
 */
export const practitionerWeeklyHours = appSchema.table(
  'practitioner_weekly_hours',
  {
    practitionerId: uuid('practitioner_id').notNull(),
    /** ISO weekday: 1 is Monday, 7 is Sunday. */
    weekday: integer('weekday').notNull(),
    startMinute: integer('start_minute').notNull(),
    endMinute: integer('end_minute').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'practitioner_weekly_hours_pk',
      columns: [table.practitionerId, table.weekday, table.startMinute],
    }),
    foreignKey({
      name: 'practitioner_weekly_hours_practitioner_id_fk',
      columns: [table.practitionerId],
      foreignColumns: [practitionerProfiles.userId],
    }).onDelete('cascade'),
    check('practitioner_weekly_hours_weekday_check', sql`${table.weekday} between 1 and 7`),
    check(
      'practitioner_weekly_hours_minutes_check',
      sql`${table.startMinute} >= 0 and ${table.startMinute} < ${table.endMinute} and ${table.endMinute} <= 1440`,
    ),
  ],
);

/**
 * One-off changes to the weekly hours. No reason is stored: it could be health information, and
 * nothing needs it. Added and removed, never edited. Classification: personal.
 */
export const practitionerAvailabilityExceptions = appSchema.table(
  'practitioner_availability_exceptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    practitionerId: uuid('practitioner_id').notNull(),
    kind: text('kind').$type<AvailabilityExceptionKind>().notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'practitioner_availability_exceptions_practitioner_id_fk',
      columns: [table.practitionerId],
      foreignColumns: [practitionerProfiles.userId],
    }).onDelete('cascade'),
    index('practitioner_availability_exceptions_ends_at_idx').on(
      table.practitionerId,
      table.endsAt,
    ),
    check(
      'practitioner_availability_exceptions_kind_check',
      sql`${table.kind} in ('time_off', 'extra_hours')`,
    ),
    check(
      'practitioner_availability_exceptions_range_check',
      sql`${table.startsAt} < ${table.endsAt}`,
    ),
  ],
);
