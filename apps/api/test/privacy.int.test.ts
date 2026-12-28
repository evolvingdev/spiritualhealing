import { randomUUID } from 'node:crypto';
import { parseBookingId, parsePaymentId } from '@spiritualhealing/domain';
import {
  CURRENT_POLICY_VERSIONS,
  EXPORT_SECTIONS,
  type ClientBooking,
  type ExportPage,
  type ExportSection,
  type PaymentCheckout,
} from '@spiritualhealing/shared';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { NotificationsService } from '../src/notifications/notifications.service.js';
import { PaymentSyncService } from '../src/payments/payment-sync.service.js';
import { SettlementService } from '../src/payments/settlement.service.js';
import { RetentionJob } from '../src/privacy/retention.job.js';
import { ApiHarness, DAY_MS, type SignedIn } from './support/api-harness.js';
import { expectErrorEnvelope } from './support/error-envelope.js';

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

describe('a person’s rights over their data (API)', () => {
  let api: ApiHarness;
  let call: ApiHarness['call'];
  let fixtures: ApiHarness['fixtures'];

  const day = (daysAgo: number) => TODAY.format(new Date(Date.now() - daysAgo * DAY_MS));

  const hold = async (client: SignedIn, serviceId: string, days = 5) => {
    const held = await call(
      'post',
      '/bookings',
      client.token,
      { serviceId, startsAt: api.indianTime(days, 9).toISOString() },
      { 'Idempotency-Key': randomUUID() },
    );
    expect(held.status).toBe(201);
    return held.body as ClientBooking;
  };
  const pay = async (client: SignedIn, bookingId: string) => {
    const started = await call('post', `/bookings/${bookingId}/payment`, client.token);
    const { orderId, amountMinor } = started.body as PaymentCheckout;
    api.testApp.paymentProvider.addPayment({ id: orderId, amountMinor, currency: 'INR' });
    const paymentId = parsePaymentId((await fixtures.paymentFor(bookingId))?.id ?? '');
    if (paymentId !== null) {
      await api.testApp.app.get(PaymentSyncService).sync(paymentId);
    }
  };
  const settle = async (bookingId: string) => {
    await fixtures.shiftBooking(bookingId, new Date(Date.now() - 2 * DAY_MS));
    const id = parseBookingId(bookingId);
    if (id !== null) {
      await api.testApp.app.get(SettlementService).settle(id);
    }
  };
  /** A client with something in every part of the product. */
  const livedIn = async () => {
    const [client, practitioner] = await Promise.all([
      api.readyClient('Exported Person'),
      api.publishPractitioner(),
    ]);
    const { token } = client;
    await api.giveConsent(token, 'session_records');
    await api.giveConsent(token, 'self_tracking');
    const booking = await hold(client, practitioner.serviceId);
    await pay(client, booking.id);
    await call('put', `/bookings/${booking.id}/intake`, token, { content: 'Exported intake' });
    for (const daysAgo of [0, 1, 2]) {
      await call('put', `/tracking/mood/${day(daysAgo)}`, token, {
        mood: 5 + daysAgo,
        energy: 5,
        stress: 5,
        sleepHours: 8,
        activities: [],
        notes: null,
      });
    }
    const practice = await call('post', '/tracking/practices', token, {
      name: 'Exported practice',
      type: 'yoga',
      targetMinutes: 30,
      frequency: 'daily',
      description: null,
    });
    await call('post', `/tracking/practices/${(practice.body as { id: string }).id}/logs`, token, {
      date: day(0),
      durationMinutes: 30,
      mood: null,
      clarity: null,
      peace: null,
      gratitude: null,
      insights: 'Exported insight',
      challenges: null,
      notes: null,
    });
    await call('post', '/tracking/journal', token, {
      date: day(0),
      entry: { kind: 'free_text', text: 'Exported journal', mood: null, reflection: null },
    });
    return { client, practitioner, booking };
  };
  const exportAll = async (token: string, section: ExportSection, limit = 50) => {
    const items: unknown[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const query: string = cursor === '' ? '' : `&cursor=${cursor}`;
      const page = await call('get', `/me/data-export/${section}?limit=${limit}${query}`, token);
      expect(page.status).toBe(200);
      const body = page.body as ExportPage;
      items.push(...body.items);
      cursor = body.nextCursor;
    }
    return items;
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

  describe('exporting', () => {
    it('hands over everything readable, section by section, on the record', async () => {
      const { client, booking } = await livedIn();
      const { token, identity } = client;
      expect(await exportAll(token, 'account')).toMatchObject([
        {
          email: identity.email,
          profile: { displayName: 'Exported Person' },
          consents: [{ purpose: 'session_records' }, { purpose: 'self_tracking' }],
        },
      ]);
      expect(await exportAll(token, 'bookings')).toMatchObject([
        { id: booking.id, status: 'confirmed', priceMinor: 150_000 },
      ]);
      expect(await exportAll(token, 'intakes')).toMatchObject([{ content: 'Exported intake' }]);
      expect(await exportAll(token, 'mood', 1)).toMatchObject([
        { date: day(2), mood: 7 },
        { date: day(1), mood: 6 },
        { date: day(0), mood: 5 },
      ]);
      expect(await exportAll(token, 'practices')).toMatchObject([{ name: 'Exported practice' }]);
      expect(await exportAll(token, 'practice_logs')).toMatchObject([
        { insights: 'Exported insight', durationMinutes: 30 },
      ]);
      expect(await exportAll(token, 'journal')).toMatchObject([
        { entry: { text: 'Exported journal' } },
      ]);
      expect(await exportAll(token, 'practitioner')).toEqual([]);
      const exports = (await fixtures.auditEventsFor(identity.userId)).filter(
        ({ action }) => action === 'account.data_exported',
      );
      expect(exports).toHaveLength(EXPORT_SECTIONS.length);
      expect(api.testApp.logs()).not.toMatch(/Exported (intake|insight|journal|practice)/);
    });

    it('gives each person only their own data', async () => {
      await livedIn();
      const stranger = await api.signIn('client');
      for (const section of EXPORT_SECTIONS.filter((name) => name !== 'account')) {
        expect(await exportAll(stranger.token, section)).toEqual([]);
      }
      const account = JSON.stringify(await exportAll(stranger.token, 'account'));
      expect(account).toContain(stranger.identity.email);
      expect(account).not.toContain('Exported Person');
    });

    it('gives practitioners their profile and services', async () => {
      const { token, slug } = await api.publishPractitioner();
      expect(await exportAll(token, 'practitioner')).toMatchObject([
        { profile: { slug }, services: [{ priceMinor: 150_000 }] },
      ]);
    });

    it.each([
      'everything',
      'journal?cursor=2027-01-01',
      `mood?cursor=${randomUUID()}`,
      'mood?limit=51',
    ])('rejects %s', async (request) => {
      const { token } = await api.signIn('client');
      expect((await call('get', `/me/data-export/${request}`, token)).status).toBe(400);
    });
  });

  describe('deleting an account', () => {
    it('removes the person everywhere, and keeps only the money records', async () => {
      const { client, booking } = await livedIn();
      const { userId } = client.identity;
      const blocked = await call('delete', '/me', client.token);
      expect(blocked.status).toBe(409);
      expectErrorEnvelope(blocked.body, 'account_deletion_blocked');
      expect(await fixtures.userExists(userId)).toBe(true);

      const admin = await api.signIn('admin');
      await call('get', `/admin/bookings?clientId=${userId}`, admin.token);
      await settle(booking.id);
      const correlationId = randomUUID();
      const deleted = await call('delete', '/me', client.token, undefined, {
        'X-Request-Id': correlationId,
      });
      expect(deleted.status).toBe(204);
      expect(await fixtures.userExists(userId)).toBe(false);
      expect(await fixtures.findReferences(userId)).toEqual([]);
      expect(await fixtures.bookingStatus(booking.id)).toBe('completed');
      expect(await fixtures.ledgerOf(booking.id)).toHaveLength(2);
      expect(await fixtures.actionsWithCorrelationId(correlationId)).toMatchObject([
        { action: 'account.deleted', actor_user_id: null, target_user_id: null },
      ]);
      expect((await call('get', '/me', client.token)).status).toBe(401);
    });

    it('waits for a refund that is still on its way', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const booking = await hold(client, practitioner.serviceId);
      await pay(client, booking.id);
      await call('post', `/bookings/${booking.id}/cancel`, client.token);
      expect((await call('delete', '/me', client.token)).status).toBe(409);
    });

    it('waits until a practitioner has been paid, and has no sessions left', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const booking = await hold(client, practitioner.serviceId);
      await pay(client, booking.id);
      expect((await call('delete', '/me', practitioner.token)).status).toBe(409);
      await settle(booking.id);
      expect((await call('delete', '/me', practitioner.token)).status).toBe(409);

      const admin = await api.signIn('admin');
      const earnings = await call('get', '/practitioner/earnings', practitioner.token);
      const { dueMinor } = earnings.body as { dueMinor: number };
      await call(
        'post',
        '/admin/payouts',
        admin.token,
        {
          practitionerId: practitioner.identity.userId,
          amountMinor: dueMinor,
          bankReference: 'UTR-42',
        },
        { 'Idempotency-Key': randomUUID() },
      );
      expect((await call('delete', '/me', practitioner.token)).status).toBe(204);
      expect(await fixtures.findReferences(practitioner.identity.userId)).toEqual([]);
      expect((await call('get', `/bookings/${booking.id}`, client.token)).body).toMatchObject({
        status: 'completed',
        practitioner: null,
      });
    });

    it('never happens between a new booking’s check and its insert', async () => {
      const practitioner = await api.publishPractitioner();
      const client = await api.readyClient();
      const [booked, deleted] = await Promise.all([
        call(
          'post',
          '/bookings',
          client.token,
          {
            serviceId: practitioner.serviceId,
            startsAt: api.indianTime(5, 9).toISOString(),
          },
          { 'Idempotency-Key': randomUUID() },
        ),
        call('delete', '/me', practitioner.token),
      ]);
      const hasBooking = booked.status === 201;
      expect(deleted.status).toBe(hasBooking ? 409 : 204);
      expect(await fixtures.userExists(practitioner.identity.userId)).toBe(hasBooking);
    });

    it('is not for admins, in the API or straight in the database', async () => {
      const { identity, token } = await api.signIn('admin');
      const response = await call('delete', '/me', token);
      expect(response.status).toBe(409);
      expectErrorEnvelope(response.body, 'account_deletion_blocked');
      const runtime = postgres(inject('runtimeDatabaseUrl'), { max: 1 });
      try {
        await expect(runtime`select app.erase_user(${identity.userId}::uuid)`).rejects.toThrow(
          /cannot be erased/,
        );
        await expect(runtime`delete from auth.users`).rejects.toThrow(/permission denied/);
      } finally {
        await runtime.end();
      }
      await fixtures.revokeRawRole(identity.userId, 'admin');
      expect((await call('delete', '/me', token)).status).toBe(204);
    });
  });

  describe('who may do it', () => {
    it('works for someone who refuses the new terms, who can do nothing else', async () => {
      const client = await api.signIn('client');
      await api.giveConsent(client.token, 'self_tracking');
      await fixtures.withdrawPolicyAcceptance(client.identity.userId);
      expect((await call('get', '/tracking/practices', client.token)).status).toBe(403);
      expect(await exportAll(client.token, 'account')).toHaveLength(1);
      expect((await call('delete', '/me/consents/self_tracking', client.token)).status).toBe(204);
      expect((await call('delete', '/me', client.token)).status).toBe(204);
    });

    it('needs a recent sign-in', async () => {
      const { token } = await api.signIn('client');
      api.testApp.clock.advanceBy(6 * 60 * 1000);
      for (const [method, path] of [
        ['get', '/me/data-export/account'],
        ['delete', '/me'],
      ] as const) {
        const response = await call(method, path, token);
        expect(response.status).toBe(403);
        expectErrorEnvelope(response.body, 'reauthentication_required');
        expect((await call(method, path)).status).toBe(401);
      }
    });
  });

  describe('the retention job', () => {
    it('forgets who nearly booked after 30 days, but keeps paid bookings', async () => {
      const [client, practitioner] = await Promise.all([
        api.readyClient(),
        api.publishPractitioner(),
      ]);
      const unpaid = await hold(client, practitioner.serviceId, 5);
      const paidFor = await hold(client, practitioner.serviceId, 6);
      const recent = await hold(client, practitioner.serviceId, 7);
      await pay(client, paidFor.id);
      const paidId = parseBookingId(paidFor.id);
      if (paidId !== null) {
        await api.testApp.app.get(NotificationsService).notify(paidId, 'confirmed', 'client');
      }
      expect(await fixtures.countDeliveries(paidFor.id)).toBe(1);
      await fixtures.endHold(unpaid.id);
      await fixtures.ageRecords(unpaid.id, 31);
      await fixtures.ageRecords(paidFor.id, 91);

      await api.testApp.app.get(RetentionJob).run();
      expect(await fixtures.bookingClient(unpaid.id)).toBeNull();
      expect(await fixtures.bookingClient(paidFor.id)).toBe(client.identity.userId);
      expect(await fixtures.bookingClient(recent.id)).toBe(client.identity.userId);
      expect(await fixtures.countDeliveries(paidFor.id)).toBe(0);
    });
  });

  it('asks everyone to accept the notice that describes all this', () => {
    expect(CURRENT_POLICY_VERSIONS.privacy_notice).not.toBe('2026-11-25');
    expect(CURRENT_POLICY_VERSIONS.terms_of_service).not.toBe('2026-11-25');
  });
});
