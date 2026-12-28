import {
  bookings,
  practitionerProfiles,
  userProfiles,
  userRoles,
  type BookingPartyValue,
  type Database,
  type DatabaseTransaction,
} from '@spiritualhealing/db';
import {
  parseBookingId,
  parseUserId,
  type BookingId,
  type BookingState,
  type Interval,
  type UserId,
} from '@spiritualhealing/domain';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  lt,
  lte,
  ne,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import type { InstantCursor } from '../common/http/instant-cursor.js';

/** Whose bookings a query may touch. Part of every query, so ownership can never be forgotten. */
export type BookingScope =
  | { readonly kind: 'client'; readonly clientId: UserId }
  /** Leaves out bookings that were never paid: who nearly booked is not the practitioner's business. */
  | { readonly kind: 'practitioner'; readonly practitionerId: UserId }
  | { readonly kind: 'everyone'; readonly clientId?: UserId; readonly practitionerId?: UserId };

const BOOKING_COLUMNS = {
  id: bookings.id,
  clientId: bookings.clientId,
  practitionerId: bookings.practitionerId,
  serviceId: bookings.serviceId,
  status: bookings.status,
  startsAt: bookings.startsAt,
  endsAt: bookings.endsAt,
  blockedUntil: bookings.blockedUntil,
  serviceTitle: bookings.serviceTitle,
  priceMinor: bookings.priceMinor,
  currency: bookings.currency,
  refundCutoffMinutes: bookings.refundCutoffMinutes,
  holdExpiresAt: bookings.holdExpiresAt,
  rescheduleCount: bookings.rescheduleCount,
  confirmedAt: bookings.confirmedAt,
  cancelledBy: bookings.cancelledBy,
  refundMinor: bookings.refundMinor,
} as const;

export interface BookingRecord extends BookingState {
  readonly id: BookingId;
  readonly clientId: UserId | null;
  readonly practitionerId: UserId | null;
  readonly serviceId: string | null;
  readonly endsAt: Date;
  readonly blockedUntil: Date;
  readonly serviceTitle: string;
  readonly currency: string;
  readonly confirmedAt: Date | null;
  readonly cancelledBy: BookingPartyValue | null;
  readonly refundMinor: number | null;
}

/** A booking with what its two parties may be shown about each other. */
export interface BookingDetails extends BookingRecord {
  readonly practitionerSlug: string | null;
  readonly practitionerName: string | null;
  readonly meetingUrl: string | null;
  readonly clientName: string | null;
}

export type NewBooking = Pick<
  typeof bookings.$inferInsert,
  | 'clientId'
  | 'practitionerId'
  | 'serviceId'
  | 'startsAt'
  | 'endsAt'
  | 'blockedUntil'
  | 'serviceTitle'
  | 'priceMinor'
  | 'currency'
  | 'refundCutoffMinutes'
  | 'holdExpiresAt'
  | 'idempotencyKey'
>;

export type BookingChanges = Partial<
  Pick<
    typeof bookings.$inferInsert,
    | 'status'
    | 'startsAt'
    | 'endsAt'
    | 'blockedUntil'
    | 'rescheduleCount'
    | 'confirmedAt'
    | 'cancelledAt'
    | 'cancelledBy'
    | 'refundMinor'
  >
>;

export interface BookingPage {
  readonly period: 'upcoming' | 'past';
  readonly after: InstantCursor | null;
  readonly limit: number;
}

/** Booking queries on the database or on an open transaction. No rules: those are in the domain. */
export class BookingStore {
  constructor(readonly executor: Database | DatabaseTransaction) {}

  async find(scope: BookingScope, bookingId: BookingId): Promise<BookingDetails | null> {
    const rows = await this.selectDetails().where(and(eq(bookings.id, bookingId), inScope(scope)));
    return rows[0] === undefined ? null : toDetails(rows[0]);
  }

  async list(scope: BookingScope, page: BookingPage, now: Date): Promise<BookingDetails[]> {
    const isUpcoming = page.period === 'upcoming';
    const position = sql`(${bookings.startsAt}, ${bookings.id})`;
    const after =
      page.after === null
        ? undefined
        : sql`${position} ${sql.raw(isUpcoming ? '>' : '<')} (${page.after.at.toISOString()}::timestamptz, ${page.after.id}::uuid)`;
    const rows = await this.selectDetails()
      .where(
        and(
          inScope(scope),
          isUpcoming ? gt(bookings.endsAt, now) : lte(bookings.endsAt, now),
          // Holds that ran out are noise in a list; they can still be read by ID.
          ne(bookings.status, 'expired'),
          or(ne(bookings.status, 'pending_payment'), gt(bookings.holdExpiresAt, now)),
          after,
        ),
      )
      .orderBy(
        ...(isUpcoming
          ? [asc(bookings.startsAt), asc(bookings.id)]
          : [desc(bookings.startsAt), desc(bookings.id)]),
      )
      .limit(page.limit);
    return rows.map(toDetails);
  }

  async lock(scope: BookingScope, bookingId: BookingId): Promise<BookingRecord | null> {
    const rows = await this.executor
      .select(BOOKING_COLUMNS)
      .from(bookings)
      .where(and(eq(bookings.id, bookingId), inScope(scope)))
      .for('update');
    return rows[0] === undefined ? null : toRecord(rows[0]);
  }

  /**
   * Serialises one client's new bookings, so that retries and the cap on unpaid holds are safe.
   * False when the client has not provided the name and time zone a booking needs.
   */
  async lockReadyClient(clientId: UserId): Promise<boolean> {
    const rows = await this.executor
      .select({ displayName: userProfiles.displayName, timeZone: userProfiles.timeZone })
      .from(userProfiles)
      .where(eq(userProfiles.userId, clientId))
      .for('update');
    const profile = rows[0];
    return profile !== undefined && profile.displayName !== null && profile.timeZone !== null;
  }

  async findByIdempotencyKey(clientId: UserId, key: string): Promise<BookingRecord | null> {
    const rows = await this.executor
      .select(BOOKING_COLUMNS)
      .from(bookings)
      .where(and(eq(bookings.clientId, clientId), eq(bookings.idempotencyKey, key)));
    return rows[0] === undefined ? null : toRecord(rows[0]);
  }

  async countUnpaidHolds(clientId: UserId, now: Date): Promise<number> {
    const rows = await this.executor
      .select({ total: count() })
      .from(bookings)
      .where(
        and(
          eq(bookings.clientId, clientId),
          eq(bookings.status, 'pending_payment'),
          gt(bookings.holdExpiresAt, now),
        ),
      );
    return rows[0]?.total ?? 0;
  }

  /** Frees slots whose hold has run out but whose job has not run yet. */
  async expireStaleHolds(practitionerId: UserId, now: Date): Promise<void> {
    await this.executor
      .update(bookings)
      .set({ status: 'expired', updatedAt: now })
      .where(
        and(
          eq(bookings.practitionerId, practitionerId),
          eq(bookings.status, 'pending_payment'),
          lte(bookings.holdExpiresAt, now),
        ),
      );
  }

  /** The times active bookings occupy, buffers included. */
  async findBusyTimes(
    practitionerId: UserId,
    range: Interval,
    now: Date,
    except: BookingId | null = null,
  ): Promise<Interval[]> {
    return this.executor
      .select({ startsAt: bookings.startsAt, endsAt: bookings.blockedUntil })
      .from(bookings)
      .where(
        and(
          eq(bookings.practitionerId, practitionerId),
          or(
            eq(bookings.status, 'confirmed'),
            and(eq(bookings.status, 'pending_payment'), gt(bookings.holdExpiresAt, now)),
          ),
          gt(bookings.blockedUntil, range.startsAt),
          lt(bookings.startsAt, range.endsAt),
          except === null ? undefined : ne(bookings.id, except),
        ),
      );
  }

  /** Open bookings still to come whose practitioner no longer holds the role. */
  async listWithoutPractitioner(practitionerId: UserId, now: Date): Promise<BookingId[]> {
    const role = this.executor
      .select({ one: sql`1` })
      .from(userRoles)
      .where(and(eq(userRoles.userId, practitionerId), eq(userRoles.role, 'practitioner')));
    const rows = await this.executor
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.practitionerId, practitionerId),
          inArray(bookings.status, ['pending_payment', 'confirmed']),
          gt(bookings.startsAt, now),
          notExists(role),
        ),
      );
    return rows.flatMap(({ id }) => parseBookingId(id) ?? []);
  }

  async insert(booking: NewBooking): Promise<BookingRecord> {
    const rows = await this.executor.insert(bookings).values(booking).returning(BOOKING_COLUMNS);
    return requireRow(rows[0]);
  }

  async update(bookingId: BookingId, changes: BookingChanges, now: Date): Promise<BookingRecord> {
    const rows = await this.executor
      .update(bookings)
      .set({ ...changes, updatedAt: now })
      .where(eq(bookings.id, bookingId))
      .returning(BOOKING_COLUMNS);
    return requireRow(rows[0]);
  }

  private selectDetails() {
    return this.executor
      .select({
        ...BOOKING_COLUMNS,
        practitionerSlug: practitionerProfiles.slug,
        practitionerName: practitionerProfiles.displayName,
        meetingUrl: practitionerProfiles.meetingUrl,
        clientName: userProfiles.displayName,
      })
      .from(bookings)
      .leftJoin(practitionerProfiles, eq(practitionerProfiles.userId, bookings.practitionerId))
      .leftJoin(userProfiles, eq(userProfiles.userId, bookings.clientId));
  }
}

function inScope(scope: BookingScope) {
  switch (scope.kind) {
    case 'client':
      return eq(bookings.clientId, scope.clientId);
    case 'practitioner':
      return and(
        eq(bookings.practitionerId, scope.practitionerId),
        isNotNull(bookings.confirmedAt),
      );
    case 'everyone':
      return and(
        scope.clientId === undefined ? undefined : eq(bookings.clientId, scope.clientId),
        scope.practitionerId === undefined
          ? undefined
          : eq(bookings.practitionerId, scope.practitionerId),
      );
  }
}

type StoredBooking = Omit<BookingRecord, 'id' | 'clientId' | 'practitionerId'> & {
  readonly id: string;
  readonly clientId: string | null;
  readonly practitionerId: string | null;
};

function toRecord<Row extends StoredBooking>(row: Row): Row & BookingRecord {
  const id = parseBookingId(row.id);
  if (id === null) {
    throw new Error('A stored booking ID is not a UUID');
  }
  return {
    ...row,
    id,
    clientId: row.clientId === null ? null : parseUserId(row.clientId),
    practitionerId: row.practitionerId === null ? null : parseUserId(row.practitionerId),
  };
}

function toDetails(row: StoredBooking & Omit<BookingDetails, keyof BookingRecord>): BookingDetails {
  return toRecord(row);
}

function requireRow(row: StoredBooking | undefined): BookingRecord {
  if (row === undefined) {
    throw new Error('Writing a booking returned no row');
  }
  return toRecord(row);
}
