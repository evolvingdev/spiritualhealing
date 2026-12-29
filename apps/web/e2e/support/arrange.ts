import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import {
  createConfirmedUser,
  grantRole,
  LOCAL_DATABASE_URL,
  uniqueEmail,
  uniquePassword,
} from './local-stack';

/**
 * Puts the LOCAL database (never a hosted one) in the state a test starts from. What is arranged
 * here has a test of its own that goes through the screens.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const INDIA_OFFSET_MS = 5.5 * HOUR_MS;

async function withDatabase<T>(run: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(LOCAL_DATABASE_URL, { max: 1, onnotice: () => undefined });
  try {
    return await run(sql);
  } finally {
    await sql.end();
  }
}

export interface ArrangedPractice {
  readonly userId: string;
  readonly slug: string;
  readonly serviceId: string;
}

export interface ArrangedPractitioner extends ArrangedPractice {
  readonly email: string;
}

/** A practitioner nobody signs in as. */
export async function arrangePractitioner(name: string): Promise<ArrangedPractitioner> {
  const email = uniqueEmail('arranged');
  const userId = await createConfirmedUser(email, uniquePassword());
  await grantRole(userId, 'practitioner');
  return { ...(await arrangePractice(userId, name)), email };
}

/** Can be booked every day from 09:00 to 17:00 in India, for an hour at a time. */
export async function arrangePractice(userId: string, name: string): Promise<ArrangedPractice> {
  const slug = `e2e-${randomUUID()}`;
  const serviceId = randomUUID();
  await withDatabase(async (sql) => {
    await sql.begin(async (tx) => {
      await tx`insert into app.practitioner_profiles
        (user_id, slug, display_name, headline, bio, languages, specialities, time_zone,
         meeting_url, status)
        values (${userId}, ${slug}, ${name}, 'Quiet conversations', 'We begin with silence.',
          ${['en', 'hi']}, ${['Meditation']}, 'Asia/Kolkata',
          'https://meet.google.com/abc-defg-hij', 'published')`;
      await tx`insert into app.practitioner_weekly_hours
        (practitioner_id, weekday, start_minute, end_minute)
        select ${userId}, weekday, 540, 1020 from generate_series(1, 7) as weekday`;
      await tx`insert into app.practitioner_services
        (id, practitioner_id, title, description, duration_minutes, buffer_minutes, price_minor)
        values (${serviceId}, ${userId}, 'Quiet hour', 'An hour together.', 60, 0, 150000)`;
    });
  });
  return { userId, slug, serviceId };
}

/** What a client fills in before booking. */
export async function arrangeProfile(
  userId: string,
  name: string,
  timeZone: string,
): Promise<void> {
  await withDatabase(
    (sql) => sql`insert into app.user_profiles (user_id, display_name, time_zone, locale)
      values (${userId}, ${name}, ${timeZone}, 'en-IN')`,
  );
}

/** A paid booking of an hour. Paying needs a Razorpay account, so its outcome is arranged. */
export async function arrangeConfirmedBooking(
  clientId: string,
  practitioner: ArrangedPractice,
  startsAt: Date,
): Promise<string> {
  const bookingId = randomUUID();
  const endsAt = new Date(startsAt.getTime() + HOUR_MS);
  await withDatabase(
    (sql) => sql`insert into app.bookings
      (id, client_id, practitioner_id, service_id, status, starts_at, ends_at, blocked_until,
       service_title, price_minor, currency, refund_cutoff_minutes, hold_expires_at, confirmed_at,
       idempotency_key)
      values (${bookingId}, ${clientId}, ${practitioner.userId}, ${practitioner.serviceId},
        'confirmed', ${startsAt}, ${endsAt}, ${endsAt}, 'Quiet hour', 150000, 'INR', 1440, now(),
        now(), ${randomUUID()})`,
  );
  return bookingId;
}

/** What a payment does to a held booking, as if it had just arrived. */
export async function confirmHeldBooking(bookingId: string): Promise<void> {
  await withDatabase(
    (sql) => sql`update app.bookings set status = 'confirmed', confirmed_at = now()
      where id = ${bookingId}`,
  );
}

export async function countBookings(clientId: string): Promise<number> {
  const rows = await withDatabase(
    (sql) => sql<{ total: number }[]>`select count(*)::int as total from app.bookings
      where client_id = ${clientId}`,
  );
  return rows[0]?.total ?? 0;
}

/** `hour` o'clock in India, `days` from today. India never changes its clocks. */
export function indianTime(days: number, hour: number): Date {
  const today = new Date(Date.now() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
  return new Date(Date.parse(`${today}T00:00:00+05:30`) + days * DAY_MS + hour * HOUR_MS);
}

/** What Razorpay would have reported for a paid booking, and the practitioner's share of it. */
export async function arrangePayment(
  bookingId: string,
  practitioner: ArrangedPractice,
): Promise<void> {
  const reference = randomUUID().replaceAll('-', '').slice(0, 14);
  await withDatabase(async (sql) => {
    await sql`insert into app.payments
      (booking_id, status, amount_minor, currency, commission_bps, provider_order_id,
       provider_payment_id, captured_at)
      values (${bookingId}, 'captured', 150000, 'INR', 1500, ${`order_${reference}`},
        ${`pay_${reference}`}, now())`;
    await sql`insert into app.ledger_entries
      (kind, amount_minor, currency, practitioner_id, booking_id)
      values ('earning', 127500, 'INR', ${practitioner.userId}, ${bookingId})`;
  });
}

/** How often this person opened a client's records. */
export async function countRecordViews(practitionerId: string): Promise<number> {
  const rows = await withDatabase(
    (sql) => sql<{ total: number }[]>`select count(*)::int as total from app.audit_events
      where actor_user_id = ${practitionerId}
        and action in ('practitioner.intake_viewed', 'practitioner.notes_viewed')`,
  );
  return rows[0]?.total ?? 0;
}
