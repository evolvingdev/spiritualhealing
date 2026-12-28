import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { appSchema } from './app-schema.js';
import { practitionerProfiles } from './practitioner-profiles.js';

/**
 * What a practitioner offers, for how long and at what price. Classification: public while active.
 * Never deleted by the API, only deactivated: past bookings refer to it.
 */
export const practitionerServices = appSchema.table(
  'practitioner_services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    practitionerId: uuid('practitioner_id').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    bufferMinutes: integer('buffer_minutes').notNull(),
    /** In paise: money is always integer minor units plus a currency (CLAUDE.md). */
    priceMinor: bigint('price_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull().default('INR'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    foreignKey({
      name: 'practitioner_services_practitioner_id_fk',
      columns: [table.practitionerId],
      foreignColumns: [practitionerProfiles.userId],
    }).onDelete('cascade'),
    index('practitioner_services_practitioner_id_idx').on(table.practitionerId),
    check(
      'practitioner_services_text_length_check',
      sql`char_length(${table.title}) between 1 and 100 and char_length(${table.description}) <= 2000`,
    ),
    check(
      'practitioner_services_duration_check',
      sql`${table.durationMinutes} between 15 and 180 and ${table.bufferMinutes} between 0 and 60`,
    ),
    check('practitioner_services_price_check', sql`${table.priceMinor} between 100 and 10000000`),
    check('practitioner_services_currency_check', sql`${table.currency} = 'INR'`),
  ],
);
