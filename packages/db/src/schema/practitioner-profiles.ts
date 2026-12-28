import { sql } from 'drizzle-orm';
import { check, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { authUsers } from 'drizzle-orm/supabase';
import { appSchema } from './app-schema.js';

export type PractitionerProfileStatus = 'draft' | 'published';

/** A published profile can be booked, so it must say where the session takes place. */
export const PUBLISHED_PROFILE_CONSTRAINT = 'practitioner_profiles_published_check';

/**
 * What clients see about a practitioner. Classification: public once published, except
 * `meeting_url` (personal: only for clients with a confirmed booking) and the moderation fields.
 * Erased by the cascade when the identity is deleted.
 */
export const practitionerProfiles = appSchema.table(
  'practitioner_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    /** The public address, fixed when the profile is created so that links keep working. */
    slug: text('slug').notNull().unique(),
    displayName: text('display_name').notNull(),
    headline: text('headline').notNull(),
    bio: text('bio').notNull(),
    languages: text('languages').array().notNull(),
    specialities: text('specialities').array().notNull(),
    /** The weekly hours are wall-clock times in this zone. */
    timeZone: text('time_zone').notNull(),
    meetingUrl: text('meeting_url'),
    status: text('status').$type<PractitionerProfileStatus>().notNull().default('draft'),
    /** Set by an admin. Hides the profile whatever its status, and only an admin can clear it. */
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check('practitioner_profiles_slug_check', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check(
      'practitioner_profiles_text_length_check',
      sql`char_length(${table.slug}) <= 64
        and char_length(${table.displayName}) between 1 and 80
        and char_length(${table.headline}) between 1 and 120
        and char_length(${table.bio}) between 1 and 4000
        and char_length(${table.timeZone}) between 1 and 64
        and char_length(${table.meetingUrl}) between 1 and 500`,
    ),
    check(
      'practitioner_profiles_lists_check',
      sql`cardinality(${table.languages}) between 1 and 13 and cardinality(${table.specialities}) <= 10`,
    ),
    check(
      PUBLISHED_PROFILE_CONSTRAINT,
      sql`${table.status} <> 'published' or ${table.meetingUrl} is not null`,
    ),
    check('practitioner_profiles_status_check', sql`${table.status} in ('draft', 'published')`),
  ],
);
