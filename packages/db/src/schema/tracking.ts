import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  primaryKey,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { authUsers } from 'drizzle-orm/supabase';
import { appSchema } from './app-schema.js';
import { bytea } from './bytea.js';

/*
 * Self-tracking (ADR 0024). Every `content` column is special-category and only ever stored
 * encrypted (ADR 0020). Dates stay readable, because lists and streaks need them. Everything is
 * deleted with the identity, and when the user withdraws the `self_tracking` consent.
 */

const ownerId = () =>
  uuid('user_id')
    .notNull()
    .references(() => authUsers.id, { onDelete: 'cascade' });

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/** How someone felt on one day: at most one check-in per day. */
export const moodCheckins = appSchema.table(
  'mood_checkins',
  {
    userId: ownerId(),
    entryDate: date('entry_date', { mode: 'string' }).notNull(),
    content: bytea('content').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [primaryKey({ name: 'mood_checkins_pk', columns: [table.userId, table.entryDate] })],
);

/** Something a person does regularly, such as an evening prayer. */
export const practices = appSchema.table(
  'practices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: ownerId(),
    content: bytea('content').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('practices_user_id_idx').on(table.userId)],
);

/**
 * One session of a practice. The duration is readable so that totals need no decryption; without
 * the practice's encrypted name it says nothing about what was done.
 */
export const practiceLogs = appSchema.table(
  'practice_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    practiceId: uuid('practice_id').notNull(),
    userId: ownerId(),
    entryDate: date('entry_date', { mode: 'string' }).notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    content: bytea('content').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: 'practice_logs_practice_id_fk',
      columns: [table.practiceId],
      foreignColumns: [practices.id],
    }).onDelete('cascade'),
    index('practice_logs_practice_id_entry_date_idx').on(
      table.practiceId,
      table.entryDate,
      table.id,
    ),
    index('practice_logs_user_id_entry_date_idx').on(table.userId, table.entryDate),
    check('practice_logs_duration_check', sql`${table.durationMinutes} between 1 and 1440`),
  ],
);

/** A private journal entry: free text, or a list of things to be grateful for. */
export const journalEntries = appSchema.table(
  'journal_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: ownerId(),
    entryDate: date('entry_date', { mode: 'string' }).notNull(),
    content: bytea('content').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('journal_entries_user_id_entry_date_idx').on(table.userId, table.entryDate, table.id),
  ],
);
