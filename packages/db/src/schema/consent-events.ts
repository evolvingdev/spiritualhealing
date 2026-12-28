import { sql } from 'drizzle-orm';
import { bigint, check, index, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { authUsers } from 'drizzle-orm/supabase';
import { appSchema } from './app-schema.js';

export type ConsentPurposeValue = 'session_records' | 'self_tracking';
export type ConsentActionValue = 'granted' | 'withdrawn';

/**
 * Each time someone gave or withdrew consent to use their sensitive data for one purpose, and
 * which wording they saw. The latest event is what applies. Append-only, as proof (ADR 0016).
 * Classification: personal. Erased by the cascade when the identity is deleted.
 */
export const consentEvents = appSchema.table(
  'consent_events',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    userId: uuid('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    purpose: text('purpose').$type<ConsentPurposeValue>().notNull(),
    action: text('action').$type<ConsentActionValue>().notNull(),
    version: text('version').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('consent_events_user_id_purpose_id_idx').on(table.userId, table.purpose, table.id),
    check(
      'consent_events_purpose_check',
      sql`${table.purpose} in ('session_records', 'self_tracking')`,
    ),
    check('consent_events_action_check', sql`${table.action} in ('granted', 'withdrawn')`),
    check('consent_events_version_check', sql`${table.version} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`),
  ],
);
