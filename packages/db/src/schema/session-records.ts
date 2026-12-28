import { index, timestamp, uuid } from 'drizzle-orm/pg-core';
import { authUsers } from 'drizzle-orm/supabase';
import { appSchema } from './app-schema.js';
import { bookings } from './bookings.js';
import { bytea } from './bytea.js';

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/**
 * What a client wants their practitioner to know before a session. `content` is special-category
 * and only ever stored encrypted (ADR 0020). Unlike the booking, it is erased with the client.
 */
export const sessionIntakes = appSchema.table(
  'session_intakes',
  {
    bookingId: uuid('booking_id')
      .primaryKey()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    content: bytea('content').notNull(),
    ...timestamps,
  },
  (table) => [index('session_intakes_client_id_idx').on(table.clientId)],
);

/**
 * A practitioner's private notes on a session. `content` is special-category and only ever stored
 * encrypted. Erased with either person: they are about the client, and belong to the practitioner.
 */
export const sessionNotes = appSchema.table(
  'session_notes',
  {
    bookingId: uuid('booking_id')
      .primaryKey()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    practitionerId: uuid('practitioner_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    content: bytea('content').notNull(),
    ...timestamps,
  },
  (table) => [
    index('session_notes_client_id_idx').on(table.clientId),
    index('session_notes_practitioner_id_idx').on(table.practitionerId),
  ],
);
