import { randomUUID } from 'node:crypto';
import type { ClientBooking } from '@spiritualhealing/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { ApiHarness, DAY_MS } from './support/api-harness.js';
import { expectErrorEnvelope } from './support/error-envelope.js';

const INTAKE = 'I have felt anxious since the funeral. कृपया धीरे चलें।';
const NOTES = 'Grieving. Suggested evening prayer.';
const EMPTY = { content: null, updatedAt: null };

describe('consents and session records (API)', () => {
  let api: ApiHarness;
  let call: ApiHarness['call'];
  let fixtures: ApiHarness['fixtures'];

  const book = async (day = 5) => {
    const [client, practitioner] = await Promise.all([
      api.readyClient(),
      api.publishPractitioner(),
    ]);
    const held = await call(
      'post',
      '/bookings',
      client.token,
      { serviceId: practitioner.serviceId, startsAt: api.indianTime(day, 9).toISOString() },
      { 'Idempotency-Key': randomUUID() },
    );
    const { id } = held.body as ClientBooking;
    return {
      client,
      practitioner,
      id,
      intakePath: `/bookings/${id}/intake`,
      practitionerPath: `/practitioner/bookings/${id}`,
    };
  };
  /** A paid booking whose client agreed to session records and wrote an intake. */
  const prepared = async () => {
    const booking = await book();
    await fixtures.confirmBooking(booking.id);
    await api.giveConsent(booking.client.token, 'session_records');
    const saved = await call('put', booking.intakePath, booking.client.token, { content: INTAKE });
    expect(saved.status).toBe(200);
    return booking;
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

  describe('consents', () => {
    it('are separate, start ungranted, and keep their history', async () => {
      const { identity, token } = await api.signIn('client');
      const before = await call('get', '/me/consents', token);
      expect(before.body).toMatchObject({
        items: [
          { purpose: 'session_records', isGranted: false, decidedAt: null },
          { purpose: 'self_tracking', isGranted: false, decidedAt: null },
        ],
      });

      await api.giveConsent(token, 'self_tracking');
      await api.giveConsent(token, 'self_tracking');
      expect((await call('get', '/me/consents', token)).body).toMatchObject({
        items: [{ isGranted: false }, { isGranted: true }],
      });
      expect((await call('delete', '/me/consents/self_tracking', token)).status).toBe(204);
      expect((await call('delete', '/me/consents/self_tracking', token)).status).toBe(204);
      expect(await fixtures.consentHistory(identity.userId)).toEqual([
        { purpose: 'self_tracking', action: 'granted' },
        { purpose: 'self_tracking', action: 'withdrawn' },
      ]);
      const events = await fixtures.auditEventsFor(identity.userId);
      expect(events.map(({ action }) => action)).toEqual([
        'account.consent_granted',
        'account.consent_withdrawn',
      ]);
    });

    it('count only for the wording in force, and only for known purposes', async () => {
      const { token } = await api.signIn('client');
      const outdated = await call('put', '/me/consents/session_records', token, {
        version: '2020-01-01',
      });
      expect(outdated.status).toBe(409);
      expectErrorEnvelope(outdated.body, 'policy_version_outdated');
      expect((await call('delete', '/me/consents/marketing', token)).status).toBe(400);
    });
  });

  describe('intake', () => {
    it('needs consent, then reaches the practitioner, who is audited for reading it', async () => {
      const booking = await book();
      const { client, practitioner, intakePath, practitionerPath, id } = booking;
      expect((await call('get', intakePath, client.token)).body).toEqual(EMPTY);

      const refused = await call('put', intakePath, client.token, { content: INTAKE });
      expect(refused.status).toBe(403);
      expectErrorEnvelope(refused.body, 'consent_required');
      expect((await call('get', intakePath, client.token)).body).toEqual(EMPTY);

      await api.giveConsent(client.token, 'session_records');
      const saved = await call('put', intakePath, client.token, { content: INTAKE });
      expect(saved.body).toMatchObject({ content: INTAKE });

      const beforePayment = await call('get', `${practitionerPath}/intake`, practitioner.token);
      expect(beforePayment.status).toBe(404);
      await fixtures.confirmBooking(id);
      const read = await call('get', `${practitionerPath}/intake`, practitioner.token);
      expect(read.body).toMatchObject({ content: INTAKE });
      expect(await fixtures.auditEventsFor(client.identity.userId)).toContainEqual(
        expect.objectContaining({
          action: 'practitioner.intake_viewed',
          actor_user_id: practitioner.identity.userId,
          details: { bookingId: id },
        }),
      );
    });

    it('closes when the session is over or cancelled', async () => {
      const { client, practitioner, intakePath, practitionerPath, id } = await prepared();
      await fixtures.shiftBooking(id, new Date(Date.now() - DAY_MS));
      const late = await call('put', intakePath, client.token, { content: 'too late' });
      expect(late.status).toBe(409);
      expectErrorEnvelope(late.body, 'invalid_booking_state');
      expect((await call('get', intakePath, client.token)).body).toMatchObject({ content: INTAKE });

      await call('post', `${practitionerPath}/cancel`, practitioner.token);
      expect((await call('get', `${practitionerPath}/intake`, practitioner.token)).status).toBe(
        404,
      );
    });

    it.each([
      ['nothing', { content: '   ' }],
      ['too much', { content: 'a'.repeat(4001) }],
      ['a hidden control character', { content: 'a\u0000b' }],
      ['an unknown field', { content: 'a', shareWith: 'everyone' }],
    ])('refuses %s', async (_case, body) => {
      const { client, intakePath } = await book();
      expect((await call('put', intakePath, client.token, body)).status).toBe(400);
    });
  });

  describe('session notes', () => {
    it('are private to the practitioner, and audited when saved and read', async () => {
      const { client, practitioner, practitionerPath, id } = await prepared();
      const path = `${practitionerPath}/notes`;
      expect((await call('get', path, practitioner.token)).body).toEqual(EMPTY);
      const saved = await call('put', path, practitioner.token, { content: NOTES });
      expect(saved.body).toMatchObject({ content: NOTES });

      expect((await call('get', path, client.token)).status).toBe(403);
      const asClient = await call('get', `/bookings/${id}`, client.token);
      expect(JSON.stringify(asClient.body)).not.toContain('Grieving');
      const actions = (await fixtures.auditEventsFor(client.identity.userId)).map(
        ({ action }) => action,
      );
      expect(actions).toEqual([
        'account.consent_granted',
        'practitioner.notes_viewed',
        'practitioner.notes_saved',
      ]);
    });

    it('cannot be kept about a client who has not agreed', async () => {
      const { practitioner, practitionerPath, id } = await book();
      await fixtures.confirmBooking(id);
      const response = await call('put', `${practitionerPath}/notes`, practitioner.token, {
        content: NOTES,
      });
      expect(response.status).toBe(403);
      expectErrorEnvelope(response.body, 'consent_required');
    });
  });

  describe('encryption', () => {
    it('leaves nothing readable in the database', async () => {
      const { client, practitioner, practitionerPath } = await prepared();
      await call('put', `${practitionerPath}/notes`, practitioner.token, { content: NOTES });
      const { userId } = client.identity;
      const stored = [
        ...(await fixtures.rawContent('session_intakes', userId)),
        ...(await fixtures.rawContent('session_notes', userId)),
      ];
      expect(stored).toHaveLength(2);
      for (const raw of stored) {
        expect(raw).not.toMatch(/anxious|funeral|Grieving|prayer/);
      }
    });

    it('will not open one booking’s content in place of another’s', async () => {
      const [mine, theirs] = await Promise.all([prepared(), prepared()]);
      await fixtures.copyIntake(theirs.id, mine.id);
      const response = await call('get', mine.intakePath, mine.client.token);
      expect(response.status).toBe(500);
      expect(JSON.stringify(response.body)).not.toContain('anxious');
    });
  });

  describe('withdrawing consent', () => {
    it('deletes the intake and the notes, and stops new ones', async () => {
      const { client, practitioner, intakePath, practitionerPath } = await prepared();
      await call('put', `${practitionerPath}/notes`, practitioner.token, { content: NOTES });
      expect((await call('delete', '/me/consents/session_records', client.token)).status).toBe(204);

      expect((await call('get', intakePath, client.token)).body).toEqual(EMPTY);
      const notes = await call('get', `${practitionerPath}/notes`, practitioner.token);
      expect(notes.body).toEqual(EMPTY);
      const again = await call('put', `${practitionerPath}/notes`, practitioner.token, {
        content: NOTES,
      });
      expect(again.status).toBe(403);
    });

    it('leaves nothing behind even when it races with writing', async () => {
      const { client, intakePath } = await prepared();
      const write = () => call('put', intakePath, client.token, { content: INTAKE });
      await Promise.all([
        write(),
        write(),
        call('delete', '/me/consents/session_records', client.token),
        write(),
        write(),
      ]);
      expect(await fixtures.rawContent('session_intakes', client.identity.userId)).toEqual([]);
    });
  });

  it('answers 404 for other people’s bookings', async () => {
    const { intakePath, practitionerPath } = await prepared();
    const [client, practitioner] = await Promise.all([
      api.readyClient(),
      api.publishPractitioner(),
    ]);
    const attempts = [
      await call('get', intakePath, client.token),
      await call('put', intakePath, client.token, { content: 'x' }),
      await call('get', `${practitionerPath}/intake`, practitioner.token),
      await call('get', `${practitionerPath}/notes`, practitioner.token),
      await call('put', `${practitionerPath}/notes`, practitioner.token, { content: 'x' }),
    ];
    expect(attempts.map(({ status }) => status)).toEqual([404, 404, 404, 404, 404]);
  });

  it('erases the content with the client, and never logs any of it', async () => {
    const { client } = await prepared();
    const { userId } = client.identity;
    await fixtures.deleteUser(userId);
    expect(await fixtures.rawContent('session_intakes', userId)).toEqual([]);
    expect(api.testApp.logs()).not.toMatch(/anxious|funeral|Grieving|prayer/);
  });
});
