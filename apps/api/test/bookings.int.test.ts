import { randomUUID } from 'node:crypto';
import type { AdminBookingList, ClientBooking, ClientBookingList } from '@spiritualhealing/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { parseUserId } from '@spiritualhealing/domain';
import { HoldExpiryJob } from '../src/bookings/hold-expiry.job.js';
import { PractitionerDepartureJob } from '../src/bookings/practitioner-departure.job.js';
import {
  ApiHarness,
  DAY_MS,
  HOUR_MS,
  MEETING_URL,
  SERVICE,
  type PublishedPractitioner,
  type SignedIn,
} from './support/api-harness.js';
import { expectErrorEnvelope } from './support/error-envelope.js';

const HOLD_MS = 15 * 60 * 1000;

describe('bookings (API)', () => {
  let api: ApiHarness;
  let call: ApiHarness['call'];
  let fixtures: ApiHarness['fixtures'];

  const book = (
    client: SignedIn,
    practitioner: PublishedPractitioner,
    startsAt: Date,
    key: string = randomUUID(),
  ) =>
    call(
      'post',
      '/bookings',
      client.token,
      { serviceId: practitioner.serviceId, startsAt: startsAt.toISOString() },
      { 'Idempotency-Key': key },
    );

  /** A booking that has been paid for. */
  const confirmed = async (startsAt = api.indianTime(5, 9)) => {
    const [client, practitioner] = await Promise.all([
      api.readyClient(),
      api.publishPractitioner(),
    ]);
    const response = await book(client, practitioner, startsAt);
    expect(response.status).toBe(201);
    const booking = response.body as ClientBooking;
    await fixtures.confirmBooking(booking.id);
    return { client, practitioner, booking, path: `/bookings/${booking.id}` };
  };

  beforeAll(async () => {
    api = await ApiHarness.start({
      runtime: inject('runtimeDatabaseUrl'),
      fixtures: inject('fixturesDatabaseUrl'),
    });
    ({ call, fixtures } = api);
  });

  beforeEach(() => {
    api.testApp.clock.reset();
  });

  afterAll(async () => {
    await api.stop();
  });

  describe('holding a slot', () => {
    it('copies the terms from the service and takes the slot off the list', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const startsAt = api.indianTime(5, 9);
      const before = Date.now();
      const response = await book(client, practitioner, startsAt);

      expect(response.status).toBe(201);
      const booking = response.body as ClientBooking;
      expect(booking).toMatchObject({
        status: 'pending_payment',
        serviceId: practitioner.serviceId,
        practitioner: { slug: practitioner.slug, displayName: 'Asha Rao' },
        serviceTitle: SERVICE.title,
        startsAt: startsAt.toISOString(),
        endsAt: new Date(startsAt.getTime() + HOUR_MS).toISOString(),
        priceMinor: SERVICE.priceMinor,
        freeCancellationUntil: new Date(startsAt.getTime() - DAY_MS).toISOString(),
        canCancel: true,
        canReschedule: false,
        meetingUrl: null,
        refundMinor: null,
      });
      const holdMs = Date.parse(booking.holdExpiresAt ?? '') - before;
      expect(holdMs).toBeGreaterThanOrEqual(HOLD_MS);
      expect(holdMs).toBeLessThan(HOLD_MS + 10_000);

      // 09:00-10:00 plus the 15-minute buffer: the next free start is 10:15.
      const free = await api.slotStarts(practitioner, startsAt, api.indianTime(5, 24));
      expect(free[0]).toBe(new Date(startsAt.getTime() + 1.25 * HOUR_MS).toISOString());

      await call('patch', `/practitioner/services/${practitioner.serviceId}`, practitioner.token, {
        priceMinor: 999_900,
        title: 'Renamed',
      });
      const unchanged = await call('get', `/bookings/${booking.id}`, client.token);
      expect(unchanged.body).toMatchObject({
        priceMinor: SERVICE.priceMinor,
        serviceTitle: SERVICE.title,
      });
    });

    it('gives one slot to exactly one of 20 people asking at the same moment', async () => {
      const practitioner = await api.publishPractitioner();
      const clients = await Promise.all(Array.from({ length: 20 }, () => api.readyClient()));
      const startsAt = api.indianTime(6, 10);

      const responses = await Promise.all(
        clients.map((client) => book(client, practitioner, startsAt)),
      );
      const statuses = responses.map(({ status }) => status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(1);
      expect(statuses.filter((status) => status === 409)).toHaveLength(19);
      for (const { status, body } of responses) {
        if (status === 409) {
          expectErrorEnvelope(body, 'slot_unavailable');
        }
      }
      expect(await fixtures.countBookingsWith(practitioner.identity.userId)).toBe(1);
    });

    it('is refused by the database itself, whatever the API does', async () => {
      const { identity } = await api.publishPractitioner();
      const startsAt = api.indianTime(7, 9);
      await fixtures.insertRawBooking(identity.userId, startsAt);
      await expect(
        fixtures.insertRawBooking(identity.userId, new Date(startsAt.getTime() + 1)),
      ).rejects.toThrow(/bookings_no_double_booking/);
      await fixtures.insertRawBooking(identity.userId, new Date(startsAt.getTime() + HOUR_MS));
    });

    it('returns the same booking for a retry, and refuses the key for anything else', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const key = randomUUID();
      const startsAt = api.indianTime(5, 9);
      const attempts = await Promise.all(
        Array.from({ length: 5 }, () => book(client, practitioner, startsAt, key)),
      );
      expect(attempts.map(({ status }) => status)).toEqual([201, 201, 201, 201, 201]);
      expect(new Set(attempts.map(({ body }) => (body as ClientBooking).id)).size).toBe(1);

      const other = await book(client, practitioner, api.indianTime(6, 9), key);
      expect(other.status).toBe(409);
      expectErrorEnvelope(other.body, 'idempotency_key_reused');
    });

    it('needs an idempotency key', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const response = await book(client, practitioner, api.indianTime(5, 9), 'not-a-uuid');
      expect(response.status).toBe(400);
      expectErrorEnvelope(response.body, 'validation_error');
    });

    it('allows three unpaid holds at a time, and counts again once one runs out', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const held = [];
      for (const day of [5, 6, 7]) {
        const response = await book(client, practitioner, api.indianTime(day, 9));
        expect(response.status).toBe(201);
        held.push((response.body as ClientBooking).id);
      }
      const fourth = await book(client, practitioner, api.indianTime(8, 9));
      expect(fourth.status).toBe(409);
      expectErrorEnvelope(fourth.body, 'limit_reached');

      await fixtures.endHold(held[0] ?? '');
      expect((await book(client, practitioner, api.indianTime(8, 9))).status).toBe(201);
    });

    it('frees a slot the moment its hold runs out, before any job runs', async () => {
      const [first, second, practitioner] = await Promise.all([
        api.readyClient(),
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const startsAt = api.indianTime(5, 9);
      const { id } = (await book(first, practitioner, startsAt)).body as ClientBooking;
      expect((await book(second, practitioner, startsAt)).status).toBe(409);

      await fixtures.endHold(id);
      expect((await call('get', `/bookings/${id}`, first.token)).body).toMatchObject({
        status: 'expired',
        holdExpiresAt: null,
        canCancel: false,
      });
      expect((await book(second, practitioner, startsAt)).status).toBe(201);
      expect(await fixtures.bookingStatus(id)).toBe('expired');
    });

    it.each([
      ['outside working hours', 5, 13],
      ['too late for the session to fit', 5, 11.25],
      ['off the quarter hour', 5, 9.1],
      ['too soon', 0, 0],
      ['too far ahead', 95, 9],
    ])('refuses a start that is %s', async (_case, days, hour) => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const response = await book(client, practitioner, api.indianTime(days, hour));
      expect(response.status).toBe(409);
      expectErrorEnvelope(response.body, 'slot_unavailable');
    });

    it('refuses a price, status or practitioner sent by the client', async () => {
      const client = await api.readyClient();
      for (const extra of [{ priceMinor: 100 }, { status: 'confirmed' }, { practitionerId: 'x' }]) {
        const response = await call(
          'post',
          '/bookings',
          client.token,
          { serviceId: randomUUID(), startsAt: api.indianTime(5, 9).toISOString(), ...extra },
          { 'Idempotency-Key': randomUUID() },
        );
        expect(response.status).toBe(400);
      }
    });

    it('needs a name and time zone first', async () => {
      const [client, practitioner] = await Promise.all([
        api.signIn('client'),
        api.publishPractitioner(),
      ]);
      const response = await book(client, practitioner, api.indianTime(5, 9));
      expect(response.status).toBe(409);
      expectErrorEnvelope(response.body, 'profile_incomplete');
    });

    it('is closed for hidden practitioners, and for booking yourself', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      await fixtures.insertRawRole(practitioner.identity.userId, 'client');
      await call('patch', '/me/profile', practitioner.token, {
        displayName: 'Asha',
        timeZone: 'UTC',
      });
      expect((await book(practitioner, practitioner, api.indianTime(5, 9))).status).toBe(400);

      await call('post', '/practitioner/profile/unpublish', practitioner.token);
      expect((await book(client, practitioner, api.indianTime(5, 9))).status).toBe(404);
    });
  });

  describe('the hold-expiry job', () => {
    it('expires an unpaid booking, but never a paid one or one still in time', async () => {
      const job = api.testApp.app.get(HoldExpiryJob);
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const { id } = (await book(client, practitioner, api.indianTime(5, 9))).body as ClientBooking;

      await job.run(id);
      expect(await fixtures.bookingStatus(id)).toBe('pending_payment');
      await fixtures.endHold(id);
      await job.run(id);
      expect(await fixtures.bookingStatus(id)).toBe('expired');

      const paid = await confirmed();
      await fixtures.endHold(paid.booking.id);
      await job.run(paid.booking.id);
      expect(await fixtures.bookingStatus(paid.booking.id)).toBe('confirmed');
    });
  });

  describe('cancelling', () => {
    it('refunds a client in full up to 24 hours before, once', async () => {
      const { client, practitioner, path, booking } = await confirmed();
      const cancelled = await api.cancelOwn(path, client.token);
      expect(cancelled.status).toBe(200);
      expect(cancelled.body).toMatchObject({
        status: 'cancelled',
        cancelledBy: 'client',
        refundMinor: SERVICE.priceMinor,
        meetingUrl: null,
      });
      expect((await api.cancelOwn(path, client.token)).body).toEqual(cancelled.body);

      const other = await api.readyClient();
      expect((await book(other, practitioner, new Date(booking.startsAt))).status).toBe(201);
    });

    it('refunds nothing inside 24 hours, and stops once the session starts', async () => {
      const { client, path, booking } = await confirmed();
      await fixtures.shiftBooking(booking.id, new Date(Date.now() + 23 * HOUR_MS));
      const late = await api.cancelOwn(path, client.token);
      expect(late.body).toMatchObject({ status: 'cancelled', refundMinor: 0 });

      const started = await confirmed();
      await fixtures.shiftBooking(started.booking.id, new Date(Date.now() - 60_000));
      const tooLate = await api.cancelOwn(started.path, started.client.token);
      expect(tooLate.status).toBe(409);
      expectErrorEnvelope(tooLate.body, 'invalid_booking_state');
    });

    it('never cancels on what the client was told before something changed', async () => {
      const { client, path, booking } = await confirmed();
      const cancel = (expectedStatus: string, expectedRefundMinor: number) =>
        call('post', `${path}/cancel`, client.token, { expectedStatus, expectedRefundMinor });

      // The page still said "not paid yet": the payment has arrived since.
      const stale = await cancel('pending_payment', 0);
      expect(stale.status).toBe(409);
      expectErrorEnvelope(stale.body, 'booking_changed');

      // The page still promised the money back: the deadline has passed since.
      await fixtures.shiftBooking(booking.id, new Date(Date.now() + 23 * HOUR_MS));
      const tooLate = await cancel('confirmed', booking.priceMinor);
      expectErrorEnvelope(tooLate.body, 'booking_changed');
      expect(await fixtures.bookingStatus(booking.id)).toBe('confirmed');

      // Told the truth, the client may still go ahead. Saying nothing is not enough.
      expect((await call('post', `${path}/cancel`, client.token)).status).toBe(400);
      expect((await cancel('confirmed', 0)).body).toMatchObject({
        status: 'cancelled',
        refundMinor: 0,
      });
    });

    it('always refunds in full when the practitioner cancels', async () => {
      const { client, practitioner, path, booking } = await confirmed();
      await fixtures.shiftBooking(booking.id, new Date(Date.now() + HOUR_MS));
      const response = await call('post', `/practitioner${path}/cancel`, practitioner.token);
      expect(response.body).toMatchObject({ cancelledBy: 'practitioner', refundMinor: 150_000 });
      expect((await api.cancelOwn(path, client.token)).status).toBe(409);
    });

    it('lets an admin cancel a no-show with a full refund, audited once', async () => {
      const { client, path, booking } = await confirmed();
      const admin = await api.signIn('admin');
      await fixtures.shiftBooking(booking.id, new Date(Date.now() - 3 * HOUR_MS));
      const response = await call('post', `/admin${path}/cancel`, admin.token);
      expect(response.body).toMatchObject({ cancelledBy: 'admin', refundMinor: 150_000 });
      await call('post', `/admin${path}/cancel`, admin.token);

      const events = await fixtures.auditEventsFor(client.identity.userId);
      expect(events).toMatchObject([
        {
          action: 'admin.booking_cancelled',
          actor_user_id: admin.identity.userId,
          details: { bookingId: booking.id },
        },
      ]);
    });
  });

  describe('when a practitioner loses the role', () => {
    const revoke = async (practitionerId: string) => {
      const admin = await api.signIn('admin');
      const path = `/admin/users/${practitionerId}/roles/practitioner`;
      expect((await call('delete', path, admin.token)).status).toBe(200);
      return { path, admin };
    };
    const runJob = async (practitionerId: string) => {
      const id = parseUserId(practitionerId);
      if (id !== null) {
        await api.testApp.app.get(PractitionerDepartureJob).run(id);
      }
    };

    it('refunds every session still to come, paid or not, and leaves past ones alone', async () => {
      const { client, practitioner, path, booking } = await confirmed();
      const { userId } = practitioner.identity;
      const held = (await book(client, practitioner, api.indianTime(6, 9))).body as ClientBooking;
      const past = (await book(client, practitioner, api.indianTime(7, 9))).body as ClientBooking;
      await fixtures.confirmBooking(past.id);
      await fixtures.shiftBooking(past.id, new Date(Date.now() - 2 * HOUR_MS));

      await revoke(userId);
      expect(await fixtures.countJobs('bookings.cancel-for-practitioner', userId)).toBe(1);
      await runJob(userId);
      await runJob(userId);
      expect((await call('get', path, client.token)).body).toMatchObject({
        status: 'cancelled',
        cancelledBy: 'admin',
        refundMinor: SERVICE.priceMinor,
      });
      expect(await fixtures.countJobs('bookings.refund', booking.id)).toBe(1);
      expect(await fixtures.bookingStatus(held.id)).toBe('cancelled');
      expect(await fixtures.bookingStatus(past.id)).toBe('confirmed');
      expect((await book(client, practitioner, api.indianTime(8, 9))).status).toBe(404);
    });

    it('does nothing if the role was given back before the job ran', async () => {
      const { practitioner, booking } = await confirmed();
      const { path, admin } = await revoke(practitioner.identity.userId);
      await call('put', path, admin.token);
      await runJob(practitioner.identity.userId);
      expect(await fixtures.bookingStatus(booking.id)).toBe('confirmed');
    });
  });

  describe('rescheduling', () => {
    it('moves a paid booking once, frees the old time and keeps the price', async () => {
      const { client, practitioner, path, booking } = await confirmed();
      const target = api.indianTime(8, 11);
      const move = (startsAt: Date) =>
        call('post', `${path}/reschedule`, client.token, { startsAt: startsAt.toISOString() });

      const moved = await move(target);
      expect(moved.status).toBe(200);
      expect(moved.body).toMatchObject({
        status: 'confirmed',
        startsAt: target.toISOString(),
        endsAt: new Date(target.getTime() + HOUR_MS).toISOString(),
        priceMinor: SERVICE.priceMinor,
        canReschedule: false,
      });
      expect((await move(target)).status).toBe(200);
      const again = await move(api.indianTime(9, 9));
      expect(again.status).toBe(409);
      expectErrorEnvelope(again.body, 'invalid_booking_state');

      const other = await api.readyClient();
      expect((await book(other, practitioner, new Date(booking.startsAt))).status).toBe(201);
    });

    it('can overlap its own old time, but not someone else’s', async () => {
      const { client, practitioner, path, booking } = await confirmed();
      const other = await api.readyClient();
      const taken = api.indianTime(8, 9);
      expect((await book(other, practitioner, taken)).status).toBe(201);
      const clash = await call('post', `${path}/reschedule`, client.token, {
        startsAt: taken.toISOString(),
      });
      expect(clash.status).toBe(409);
      expectErrorEnvelope(clash.body, 'slot_unavailable');

      const halfAnHourLater = new Date(Date.parse(booking.startsAt) + HOUR_MS / 2);
      const nudged = await call('post', `${path}/reschedule`, client.token, {
        startsAt: halfAnHourLater.toISOString(),
      });
      expect(nudged.status).toBe(200);
    });

    it('stops 24 hours before the start', async () => {
      const { client, path, booking } = await confirmed();
      await fixtures.shiftBooking(booking.id, new Date(Date.now() + 23 * HOUR_MS));
      const response = await call('post', `${path}/reschedule`, client.token, {
        startsAt: api.indianTime(8, 9).toISOString(),
      });
      expect(response.status).toBe(409);
      expectErrorEnvelope(response.body, 'invalid_booking_state');
    });
  });

  describe('reading', () => {
    it('shows each side only what it should see', async () => {
      const { client, practitioner, path, booking } = await confirmed();
      const asClient = await call('get', path, client.token);
      expect(asClient.body).toMatchObject({ status: 'confirmed', meetingUrl: MEETING_URL });

      const asPractitioner = await call('get', `/practitioner${path}`, practitioner.token);
      expect(asPractitioner.body).toEqual({
        id: booking.id,
        status: 'confirmed',
        serviceTitle: SERVICE.title,
        startsAt: booking.startsAt,
        endsAt: booking.endsAt,
        priceMinor: SERVICE.priceMinor,
        currency: 'INR',
        cancelledBy: null,
        refundMinor: null,
        client: { displayName: 'Ravi Kumar' },
        canCancel: true,
      });
      expect(JSON.stringify(asClient.body)).not.toContain(practitioner.identity.userId);
      expect(api.testApp.logs()).not.toContain(MEETING_URL);
    });

    it('does not show a practitioner who nearly booked', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const { id } = (await book(client, practitioner, api.indianTime(5, 9))).body as ClientBooking;
      const byId = await call('get', `/practitioner/bookings/${id}`, practitioner.token);
      expect(byId.status).toBe(404);
      const list = await call('get', '/practitioner/bookings', practitioner.token);
      expect(list.body).toEqual({ items: [], nextCursor: null });
    });

    it('pages through upcoming and past bookings in order', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const ids: string[] = [];
      for (const day of [7, 5, 6]) {
        const { id } = (await book(client, practitioner, api.indianTime(day, 9)))
          .body as ClientBooking;
        await fixtures.confirmBooking(id);
        ids.push(id);
      }
      const [day7, day5, day6] = ids;
      const page = async (query: string) =>
        (await call('get', `/bookings?${query}`, client.token)).body as ClientBookingList;

      const first = await page('limit=2');
      expect(first.items.map(({ id }) => id)).toEqual([day5, day6]);
      const second = await page(`limit=2&cursor=${first.nextCursor ?? ''}`);
      expect(second).toMatchObject({ items: [{ id: day7 }], nextCursor: null });

      await fixtures.shiftBooking(day5 ?? '', new Date(Date.now() - 2 * DAY_MS));
      await fixtures.shiftBooking(day6 ?? '', new Date(Date.now() - DAY_MS));
      expect((await page('period=past')).items.map(({ id }) => id)).toEqual([day6, day5]);
      const forged = await call('get', '/bookings?cursor=forged', client.token);
      expect(forged.status).toBe(400);
    });

    it('keeps the record, without the person, when an identity is erased', async () => {
      const { client, practitioner, path } = await confirmed();
      await fixtures.deleteUser(client.identity.userId);
      const response = await call('get', `/practitioner${path}`, practitioner.token);
      expect(response.body).toMatchObject({ status: 'confirmed', client: null });
    });
  });

  describe('who may do what', () => {
    it('answers 404 for other people’s bookings, changing nothing', async () => {
      const { path, booking } = await confirmed();
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const startsAt = api.indianTime(8, 9).toISOString();
      const attempts = [
        await call('get', path, client.token),
        await api.cancelOwn(path, client.token),
        await call('post', `${path}/reschedule`, client.token, { startsAt }),
        await call('get', `/practitioner${path}`, practitioner.token),
        await call('post', `/practitioner${path}/cancel`, practitioner.token),
      ];
      expect(attempts.map(({ status }) => status)).toEqual([404, 404, 404, 404, 404]);
      expect(await fixtures.bookingStatus(booking.id)).toBe('confirmed');
    });

    it.each([
      ['practitioner', 'post', '/bookings'],
      ['practitioner', 'get', '/bookings'],
      ['client', 'get', '/practitioner/bookings'],
      ['client', 'get', '/admin/bookings'],
      ['practitioner', 'get', '/admin/bookings'],
      ['admin', 'get', '/bookings'],
    ] as const)('keeps a %s out of %s %s', async (role, method, path) => {
      const { token } = await api.signIn(role);
      const response = await call(method, path, token);
      expect(response.status).toBe(403);
      expectErrorEnvelope(response.body, 'forbidden');
      expect((await call(method, path)).status).toBe(401);
    });

    it('lets admins look up a person’s bookings, by ID and on the record', async () => {
      const { client, practitioner, booking } = await confirmed();
      const admin = await api.signIn('admin');
      const { userId } = client.identity;
      const response = await call('get', `/admin/bookings?clientId=${userId}`, admin.token);
      expect((response.body as AdminBookingList).items).toMatchObject([
        { id: booking.id, clientId: userId, practitionerId: practitioner.identity.userId },
      ]);
      expect(JSON.stringify(response.body)).not.toContain('Ravi');
      expect(await fixtures.auditEventsFor(userId)).toMatchObject([
        { action: 'admin.bookings_viewed', actor_user_id: admin.identity.userId },
      ]);
    });
  });
});
