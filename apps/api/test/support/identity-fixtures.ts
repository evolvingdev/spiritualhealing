import { randomUUID } from 'node:crypto';
import type { Role } from '@spiritualhealing/domain';
import { CURRENT_POLICY_VERSIONS } from '@spiritualhealing/shared';
import postgres, { type Sql } from 'postgres';

export interface TestIdentity {
  readonly userId: string;
  readonly sessionId: string;
  readonly email: string;
}

export interface CreateIdentityOptions {
  readonly roles?: readonly Role[];
  /**
   * Whether the current Terms, Privacy Notice and age attestation are accepted. Defaults to true,
   * like every account that has finished onboarding.
   */
  readonly hasAcceptedPolicies?: boolean;
  /** When the Supabase session started (defaults to now). */
  readonly sessionCreatedAt?: Date;
  /** When set, the Supabase session expires at this time (e.g. in the past). */
  readonly sessionNotAfter?: Date;
}

export interface AuditEventRow {
  readonly action: string;
  readonly actor_user_id: string | null;
  readonly target_user_id: string | null;
  readonly correlation_id: string;
  readonly details: Record<string, string>;
}

export interface PaymentRow {
  readonly id: string;
  readonly status: string;
  readonly provider_order_id: string | null;
  readonly provider_payment_id: string | null;
  readonly refund_status: string | null;
  readonly refund_minor: number | null;
}

export type SensitiveTable = keyof typeof OWNER_COLUMNS;

const OWNER_COLUMNS = {
  session_intakes: 'client_id',
  session_notes: 'client_id',
  mood_checkins: 'user_id',
  practices: 'user_id',
  practice_logs: 'user_id',
  journal_entries: 'user_id',
} as const;

/**
 * Arranges synthetic identities directly in the database, as Supabase Auth would, and reads back
 * what the API wrote. Every identity gets fresh random IDs, so tests stay independent without
 * truncating tables. Connects as the superuser: fixtures may do what the API role may not.
 */
export class IdentityFixtures {
  private readonly sql: Sql;

  constructor(fixturesDatabaseUrl: string) {
    this.sql = postgres(fixturesDatabaseUrl, { max: 2, onnotice: () => undefined });
  }

  async createIdentity(options: CreateIdentityOptions = {}): Promise<TestIdentity> {
    const identity = {
      userId: randomUUID(),
      sessionId: randomUUID(),
      email: `user-${randomUUID()}@example.test`,
    };
    await this
      .sql`insert into auth.users (id, email) values (${identity.userId}, ${identity.email})`;
    await this.sql`
      insert into auth.sessions (id, user_id, aal, created_at, not_after)
      values (
        ${identity.sessionId}, ${identity.userId}, 'aal1',
        ${options.sessionCreatedAt ?? new Date()}, ${options.sessionNotAfter ?? null}
      )
    `;
    for (const role of options.roles ?? []) {
      await this.insertRawRole(identity.userId, role);
    }
    if (options.hasAcceptedPolicies ?? true) {
      for (const [policy, version] of Object.entries(CURRENT_POLICY_VERSIONS)) {
        await this.sql`
          insert into app.policy_acceptances (user_id, policy, version)
          values (${identity.userId}, ${policy}, ${version})
        `;
      }
    }
    return identity;
  }

  /** A second Supabase session for an existing user (another device). */
  async createSession(userId: string): Promise<string> {
    const sessionId = randomUUID();
    await this
      .sql`insert into auth.sessions (id, user_id, aal) values (${sessionId}, ${userId}, 'aal1')`;
    return sessionId;
  }

  /** As if the user had finished setting up an authenticator app. */
  async addVerifiedMfaFactor(userId: string): Promise<void> {
    await this.sql`
      insert into auth.mfa_factors (id, user_id, status) values (${randomUUID()}, ${userId}, 'verified')
    `;
  }

  /** What Supabase does on sign-out, password change or admin revocation. */
  async revokeSession(sessionId: string): Promise<void> {
    await this.sql`delete from auth.sessions where id = ${sessionId}`;
  }

  /** What Supabase does when an account is deleted (erasure). */
  async deleteUser(userId: string): Promise<void> {
    await this.sql`delete from auth.users where id = ${userId}`;
  }

  async insertRawRole(userId: string, role: string): Promise<void> {
    await this.sql`insert into app.user_roles (user_id, role) values (${userId}, ${role})`;
  }

  async rolesOf(userId: string): Promise<string[]> {
    const rows = await this.sql<{ role: string }[]>`
      select role from app.user_roles where user_id = ${userId} order by role
    `;
    return rows.map(({ role }) => role);
  }

  async acceptancesOf(userId: string): Promise<{ policy: string; version: string }[]> {
    return this.sql<{ policy: string; version: string }[]>`
      select policy, version from app.policy_acceptances where user_id = ${userId} order by policy
    `;
  }

  async hasProfile(userId: string): Promise<boolean> {
    const rows = await this.sql`select 1 from app.user_profiles where user_id = ${userId}`;
    return rows.length > 0;
  }

  /** Extra services for a practitioner, without spending the API's rate limit. */
  async addServices(practitionerId: string, count: number): Promise<void> {
    await this.sql`
      insert into app.practitioner_services
        (practitioner_id, title, description, duration_minutes, buffer_minutes, price_minor)
      select ${practitionerId}, 'Service ' || n, '', 60, 0, 100000
      from generate_series(1, ${count}::int) as n
    `;
  }

  /** As a verified payment will: unpaid to confirmed. */
  async confirmBooking(bookingId: string): Promise<void> {
    await this.sql`
      update app.bookings set status = 'confirmed', confirmed_at = now() where id = ${bookingId}
    `;
  }

  async endHold(bookingId: string): Promise<void> {
    await this.sql`
      update app.bookings set hold_expires_at = now() - interval '1 second' where id = ${bookingId}
    `;
  }

  /** Moves a booking in time without the API, e.g. to put its start in the past. */
  async shiftBooking(bookingId: string, startsAt: Date): Promise<void> {
    await this.sql`
      update app.bookings
      set starts_at = ${startsAt},
          ends_at = ${startsAt}::timestamptz + (ends_at - starts_at),
          blocked_until = ${startsAt}::timestamptz + (blocked_until - starts_at)
      where id = ${bookingId}
    `;
  }

  async bookingStatus(bookingId: string): Promise<string | undefined> {
    const rows = await this.sql<{ status: string }[]>`
      select status from app.bookings where id = ${bookingId}
    `;
    return rows[0]?.status;
  }

  async countBookingsWith(practitionerId: string): Promise<number> {
    const rows = await this.sql<{ total: number }[]>`
      select count(*)::int as total from app.bookings where practitioner_id = ${practitionerId}
    `;
    return rows[0]?.total ?? 0;
  }

  /** Writes a booking straight into the table, past every check the API makes. */
  async insertRawBooking(practitionerId: string, startsAt: Date): Promise<void> {
    await this.sql`
      insert into app.bookings
        (practitioner_id, starts_at, ends_at, blocked_until, service_title, price_minor, currency,
         refund_cutoff_minutes, hold_expires_at, idempotency_key)
      values
        (${practitionerId}, ${startsAt}, ${startsAt}::timestamptz + interval '1 hour',
         ${startsAt}::timestamptz + interval '1 hour', 'Raw', 100, 'INR', 1440,
         now() + interval '15 minutes', ${randomUUID()})
    `;
  }

  async paymentFor(bookingId: string): Promise<PaymentRow | undefined> {
    const rows = await this.sql<PaymentRow[]>`
      select p.id, p.status, p.provider_order_id, p.provider_payment_id,
             r.status as refund_status, r.amount_minor::int as refund_minor
      from app.payments p left join app.refunds r on r.payment_id = p.id
      where p.booking_id = ${bookingId}
    `;
    return rows[0];
  }

  /** Every movement of money caused by one booking, in order. */
  async ledgerOf(bookingId: string): Promise<{ kind: string; amount: number }[]> {
    return this.sql<{ kind: string; amount: number }[]>`
      select l.kind, l.amount_minor::int as amount
      from app.ledger_entries l
      left join app.refunds r on r.id = l.refund_id
      join app.payments p on p.id = coalesce(l.payment_id, r.payment_id)
        or p.booking_id = l.booking_id
      where p.booking_id = ${bookingId}
      order by l.id
    `;
  }

  /** How many jobs of this kind wait for the record with this ID. */
  async countJobs(name: string, id: string): Promise<number> {
    const rows = await this.sql<{ total: number }[]>`
      select count(*)::int as total from pgboss.job
      where name = ${name} and data::text like ${`%${id}%`}
    `;
    return rows[0]?.total ?? 0;
  }

  /** The stored bytes of a sensitive column, as text, the way a leaked backup would show them. */
  async rawContent(table: SensitiveTable, ownerId: string): Promise<string[]> {
    const rows = await this.sql<{ content: Buffer }[]>`
      select content from ${this.sql(`app.${table}`)}
      where ${this.sql(OWNER_COLUMNS[table])} = ${ownerId}
    `;
    return rows.map(({ content }) => content.toString('latin1'));
  }

  /** Copies one record's ciphertext over another's, as someone with database access could. */
  async copyIntake(fromBookingId: string, toBookingId: string): Promise<void> {
    await this.sql`
      update app.session_intakes
      set content = (select content from app.session_intakes where booking_id = ${fromBookingId})
      where booking_id = ${toBookingId}
    `;
  }

  async consentHistory(userId: string): Promise<{ purpose: string; action: string }[]> {
    return this.sql<{ purpose: string; action: string }[]>`
      select purpose, action from app.consent_events where user_id = ${userId} order by id
    `;
  }

  async userExists(userId: string): Promise<boolean> {
    const rows = await this.sql`select 1 from auth.users where id = ${userId}`;
    return rows.length > 0;
  }

  /** Every table and column in `app` that still mentions this ID. */
  async findReferences(userId: string): Promise<string[]> {
    const columns = await this.sql<{ table_name: string; column_name: string }[]>`
      select table_name, column_name from information_schema.columns
      where table_schema = 'app' and data_type = 'uuid'
    `;
    const found: string[] = [];
    for (const { table_name: table, column_name: column } of columns) {
      const rows = await this.sql`
        select 1 from ${this.sql(`app.${table}`)} where ${this.sql(column)} = ${userId} limit 1
      `;
      if (rows.length > 0) {
        found.push(`${table}.${column}`);
      }
    }
    const mentions = await this.sql`
      select 1 from app.audit_events where details::text like ${`%${userId}%`} limit 1
    `;
    return mentions.length > 0 ? [...found, 'audit_events.details'] : found;
  }

  async actionsWithCorrelationId(correlationId: string): Promise<AuditEventRow[]> {
    return this.sql<AuditEventRow[]>`
      select action, actor_user_id, target_user_id, correlation_id, details
      from app.audit_events where correlation_id = ${correlationId} order by id
    `;
  }

  /** As if everything about this booking had happened `days` earlier. */
  async ageRecords(bookingId: string, days: number): Promise<void> {
    await this.sql`
      update app.bookings set created_at = created_at - make_interval(days => ${days}::int)
      where id = ${bookingId}
    `;
    await this.sql`
      update app.notification_deliveries set sent_at = sent_at - make_interval(days => ${days}::int)
      where booking_id = ${bookingId}
    `;
  }

  async bookingClient(bookingId: string): Promise<string | null | undefined> {
    const rows = await this.sql<{ client_id: string | null }[]>`
      select client_id from app.bookings where id = ${bookingId}
    `;
    return rows[0]?.client_id;
  }

  async countDeliveries(bookingId: string): Promise<number> {
    const rows = await this.sql<{ total: number }[]>`
      select count(*)::int as total from app.notification_deliveries where booking_id = ${bookingId}
    `;
    return rows[0]?.total ?? 0;
  }

  /** As someone with write access to the database could, to read an entry through the API. */
  async reassignJournalEntry(entryId: string, userId: string): Promise<void> {
    await this.sql`update app.journal_entries set user_id = ${userId} where id = ${entryId}`;
  }

  async revokeRawRole(userId: string, role: string): Promise<void> {
    await this.sql`delete from app.user_roles where user_id = ${userId} and role = ${role}`;
  }

  async withdrawPolicyAcceptance(userId: string): Promise<void> {
    await this.sql`delete from app.policy_acceptances where user_id = ${userId}`;
  }

  /** As if the API had last seen the session at `at`. */
  async recordActivity(sessionId: string, at: Date): Promise<void> {
    await this.sql`
      insert into app.session_activity (session_id, last_activity_at) values (${sessionId}, ${at})
      on conflict (session_id) do update set last_activity_at = excluded.last_activity_at
    `;
  }

  async lastActivityOf(sessionId: string): Promise<Date | null> {
    const rows = await this.sql<{ last_activity_at: Date }[]>`
      select last_activity_at from app.session_activity where session_id = ${sessionId}
    `;
    return rows[0]?.last_activity_at ?? null;
  }

  async auditEventsFor(targetUserId: string): Promise<AuditEventRow[]> {
    return this.sql<AuditEventRow[]>`
      select action, actor_user_id, target_user_id, correlation_id, details
      from app.audit_events where target_user_id = ${targetUserId} order by id
    `;
  }

  async close(): Promise<void> {
    await this.sql.end();
  }
}
