import { sql } from 'drizzle-orm';
import { check, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { authUsers } from 'drizzle-orm/supabase';
import { appSchema } from './app-schema.js';

export type UserLocaleValue = 'en-IN' | 'hi-IN';

/**
 * How a person is addressed and in which time zone and language, for bookings and emails. Each
 * field stays null until the user provides it. Classification: personal. Erased by the cascade.
 */
export const userProfiles = appSchema.table(
  'user_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    displayName: text('display_name'),
    /** IANA name, e.g. `Asia/Kolkata`. Validated by the API: Postgres has no cheap check for it. */
    timeZone: text('time_zone'),
    locale: text('locale').$type<UserLocaleValue>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check(
      'user_profiles_display_name_check',
      sql`char_length(${table.displayName}) between 1 and 80`,
    ),
    check('user_profiles_time_zone_check', sql`char_length(${table.timeZone}) between 1 and 64`),
    check('user_profiles_locale_check', sql`${table.locale} in ('en-IN', 'hi-IN')`),
  ],
);
