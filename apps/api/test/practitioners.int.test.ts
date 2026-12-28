import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { PractitionerProfileResponse } from '@spiritualhealing/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { expectErrorEnvelope } from './support/error-envelope.js';
import { IdentityFixtures, type TestIdentity } from './support/identity-fixtures.js';
import { createTestApp, type TestApp } from './support/test-app.js';
import { createTokenSigner, type TokenSigner } from './support/token-signer.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SERVICES = 30;
const MEETING_URL = 'https://meet.google.com/abc-defg-hij';
const PROFILE = {
  displayName: 'Asha Rao',
  headline: 'Meditation guide',
  bio: 'Twenty years of quiet practice.',
  languages: ['en', 'hi'],
  specialities: ['Meditation'],
  timeZone: 'Asia/Kolkata',
  meetingUrl: MEETING_URL,
};
const SERVICE = {
  title: 'Guided meditation',
  description: 'One to one.',
  durationMinutes: 60,
  bufferMinutes: 15,
  priceMinor: 150_000,
};
const EVERY_DAY = {
  weeklyHours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start: '09:00', end: '12:00' })),
};

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

describe('practitioners (API)', () => {
  let signer: TokenSigner;
  let fixtures: IdentityFixtures;
  let testApp: TestApp;

  const server = (): Server => testApp.app.getHttpServer();
  const call = async (method: Method, path: string, token?: string, body?: object) => {
    const pending = request(server())[method](`/api/v1${path}`);
    if (token !== undefined) {
      pending.set('Authorization', `Bearer ${token}`);
    }
    return body === undefined ? pending : pending.send(body);
  };
  const signIn = async (role: 'client' | 'practitioner' | 'admin') => {
    const identity = await fixtures.createIdentity({ roles: [role] });
    return { identity, token: await tokenFor(identity) };
  };
  const tokenFor = (identity: TestIdentity, aal: 'aal1' | 'aal2' = 'aal2') =>
    signer.signAccessToken({ ...identity, aal });

  /** A practitioner clients can find and book. */
  const publishPractitioner = async (profile: object = {}) => {
    const { identity, token } = await signIn('practitioner');
    await call('put', '/practitioner/profile', token, { ...PROFILE, ...profile });
    const service = await call('post', '/practitioner/services', token, SERVICE);
    await call('put', '/practitioner/availability', token, EVERY_DAY);
    const published = await call('post', '/practitioner/profile/publish', token);
    expect(published.status).toBe(200);
    const { slug } = published.body as PractitionerProfileResponse;
    return { identity, token, slug, serviceId: (service.body as { id: string }).id };
  };

  /** `days` from now, as a UTC date, at India's local midnight. */
  const indianMidnight = (days: number): Date => {
    const date = new Date(testApp.clock.now().getTime() + days * DAY_MS).toISOString().slice(0, 10);
    return new Date(`${date}T00:00:00+05:30`);
  };
  const slotsPath = (slug: string, serviceId: string, from: Date, to: Date) =>
    `/practitioners/${slug}/services/${serviceId}/slots?from=${from.toISOString()}&to=${to.toISOString()}`;
  const slotStarts = (body: unknown): string[] =>
    (body as { slots: { startsAt: string }[] }).slots.map(({ startsAt }) => startsAt);

  beforeAll(async () => {
    signer = await createTokenSigner();
    fixtures = new IdentityFixtures(inject('fixturesDatabaseUrl'));
    testApp = await createTestApp({ runtimeDatabaseUrl: inject('runtimeDatabaseUrl'), signer });
  });

  beforeEach(() => {
    testApp.clock.reset();
  });

  afterAll(async () => {
    await testApp.close();
    await fixtures.close();
  });

  describe('setting up and publishing a profile', () => {
    it('says what is missing, publishes once it is complete, and keeps the address', async () => {
      const { token } = await signIn('practitioner');
      expect((await call('get', '/practitioner/profile', token)).status).toBe(404);

      const saved = await call('put', '/practitioner/profile', token, {
        ...PROFILE,
        meetingUrl: null,
      });
      expect(saved.status).toBe(200);
      expect(saved.body).toMatchObject({
        status: 'draft',
        isSuspended: false,
        missingForPublication: ['meeting_url', 'service', 'availability'],
      });
      const { slug } = saved.body as PractitionerProfileResponse;
      expect(slug).toMatch(/^asha-rao-[a-z0-9]{6}$/);

      const tooEarly = await call('post', '/practitioner/profile/publish', token);
      expect(tooEarly.status).toBe(409);
      expectErrorEnvelope(tooEarly.body, 'practitioner_profile_incomplete');
      expect((await call('get', `/practitioners/${slug}`)).status).toBe(404);

      await call('post', '/practitioner/services', token, SERVICE);
      await call('put', '/practitioner/availability', token, EVERY_DAY);
      await call('put', '/practitioner/profile', token, { ...PROFILE, displayName: 'Asha R' });
      const published = await call('post', '/practitioner/profile/publish', token);
      expect(published.body).toMatchObject({
        slug,
        status: 'published',
        missingForPublication: [],
      });

      const hidden = await call('post', '/practitioner/profile/unpublish', token);
      expect(hidden.body).toMatchObject({ status: 'draft' });
      expect((await call('get', `/practitioners/${slug}`)).status).toBe(404);
    });

    it('will not take the meeting link off a published profile', async () => {
      const { token, slug } = await publishPractitioner();
      const response = await call('put', '/practitioner/profile', token, {
        ...PROFILE,
        meetingUrl: null,
      });
      expect(response.status).toBe(409);
      expectErrorEnvelope(response.body, 'practitioner_profile_incomplete');
      expect((await call('get', `/practitioners/${slug}`)).status).toBe(200);
    });

    it('rejects a meeting link on an unknown site', async () => {
      const { token } = await signIn('practitioner');
      const response = await call('put', '/practitioner/profile', token, {
        ...PROFILE,
        meetingUrl: 'https://meet.google.com@evil.example/x',
      });
      expect(response.status).toBe(400);
      expectErrorEnvelope(response.body, 'validation_error');
    });

    it('needs a profile before services or hours', async () => {
      const { token } = await signIn('practitioner');
      for (const [method, path, body] of [
        ['post', '/practitioner/services', SERVICE],
        ['put', '/practitioner/availability', EVERY_DAY],
      ] as const) {
        const response = await call(method, path, token, body);
        expect(response.status).toBe(409);
        expectErrorEnvelope(response.body, 'practitioner_profile_incomplete');
      }
    });
  });

  describe('services and availability', () => {
    it('changes only the fields sent, and hides a service that is switched off', async () => {
      const { token, slug, serviceId } = await publishPractitioner();
      const updated = await call('patch', `/practitioner/services/${serviceId}`, token, {
        priceMinor: 200_000,
      });
      expect(updated.body).toEqual({
        ...SERVICE,
        id: serviceId,
        priceMinor: 200_000,
        currency: 'INR',
        isActive: true,
      });

      await call('patch', `/practitioner/services/${serviceId}`, token, { isActive: false });
      expect((await call('get', `/practitioners/${slug}/services`)).body).toEqual({ items: [] });
      const from = indianMidnight(3);
      const slots = await call(
        'get',
        slotsPath(slug, serviceId, from, new Date(from.getTime() + DAY_MS)),
      );
      expect(slots.status).toBe(404);
      const own = await call('get', '/practitioner/services', token);
      expect(own.body).toMatchObject({ items: [{ id: serviceId, isActive: false }] });
    });

    it('caps services, even when several requests race for the last place', async () => {
      const { identity, token } = await publishPractitioner();
      await fixtures.addServices(identity.userId, MAX_SERVICES - 2);
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => call('post', '/practitioner/services', token, SERVICE)),
      );
      expect(responses.map(({ status }) => status).toSorted()).toEqual([201, 409, 409, 409, 409]);
      const refused = responses.find(({ status }) => status === 409);
      expectErrorEnvelope(refused?.body, 'limit_reached');
    });

    it('replaces the weekly hours as a whole, and refuses overlaps', async () => {
      const { token } = await publishPractitioner();
      const evening = { weeklyHours: [{ weekday: 5, start: '18:00', end: '24:00' }] };
      expect((await call('put', '/practitioner/availability', token, evening)).body).toEqual(
        evening,
      );
      const overlapping = {
        weeklyHours: [
          { weekday: 5, start: '18:00', end: '20:00' },
          { weekday: 5, start: '19:59', end: '21:00' },
        ],
      };
      const refused = await call('put', '/practitioner/availability', token, overlapping);
      expect(refused.status).toBe(400);
      expect((await call('get', '/practitioner/availability', token)).body).toEqual(evening);
    });

    it('refuses an exception that is already over', async () => {
      const { token } = await publishPractitioner();
      const now = testApp.clock.now().getTime();
      const response = await call('post', '/practitioner/availability/exceptions', token, {
        kind: 'time_off',
        startsAt: new Date(now - 2 * DAY_MS).toISOString(),
        endsAt: new Date(now - DAY_MS).toISOString(),
      });
      expect(response.status).toBe(400);
    });
  });

  describe('the public directory', () => {
    it('shows only allowlisted fields: no user ID, no meeting link, no buffer', async () => {
      const { identity, slug, serviceId } = await publishPractitioner();
      const profile = await call('get', `/practitioners/${slug}`);
      expect(profile.status).toBe(200);
      expect(profile.body).toEqual({
        slug,
        displayName: PROFILE.displayName,
        headline: PROFILE.headline,
        bio: PROFILE.bio,
        languages: PROFILE.languages,
        specialities: PROFILE.specialities,
        timeZone: PROFILE.timeZone,
      });

      const services = await call('get', `/practitioners/${slug}/services`);
      expect(services.body).toEqual({
        items: [
          {
            id: serviceId,
            title: SERVICE.title,
            description: SERVICE.description,
            durationMinutes: SERVICE.durationMinutes,
            priceMinor: SERVICE.priceMinor,
            currency: 'INR',
          },
        ],
      });
      const everything = JSON.stringify([profile.body, services.body]);
      expect(everything).not.toContain(identity.userId);
      expect(everything).not.toContain('meet.google.com');
    });

    it('pages through practitioners without repeating or skipping any', async () => {
      const mine = await Promise.all(
        Array.from({ length: 3 }, () => publishPractitioner({ displayName: 'Paging Test' })),
      );
      const seen: string[] = [];
      let cursor: string | null = '';
      while (cursor !== null) {
        const query: string = cursor === '' ? '' : `&cursor=${cursor}`;
        const page = await call('get', `/practitioners?limit=2${query}`);
        expect(page.status).toBe(200);
        const body = page.body as { items: { slug: string }[]; nextCursor: string | null };
        expect(body.items.length).toBeLessThanOrEqual(2);
        seen.push(...body.items.map(({ slug }) => slug));
        cursor = body.nextCursor;
      }
      expect(new Set(seen).size).toBe(seen.length);
      expect(seen).toEqual(expect.arrayContaining(mine.map(({ slug }) => slug)));
    });

    it.each(['/practitioners?limit=51', '/practitioners?role=admin', '/practitioners/NOT_A_SLUG'])(
      'rejects %s',
      async (path) => {
        const response = await call('get', path);
        expect(response.status).toBe(400);
        expectErrorEnvelope(response.body, 'validation_error');
      },
    );
  });

  describe('free times', () => {
    it('come from the weekly hours, less time off, plus extra hours', async () => {
      const { token, slug, serviceId } = await publishPractitioner();
      const midnight = indianMidnight(5);
      const local = (hour: number) => new Date(midnight.getTime() + hour * 60 * 60 * 1000);
      const path = slotsPath(slug, serviceId, midnight, local(24));

      const usual = await call('get', path);
      expect(usual.status).toBe(200);
      expect(usual.body).toMatchObject({ timeZone: 'Asia/Kolkata' });
      expect(slotStarts(usual.body)).toHaveLength(9);
      expect(slotStarts(usual.body)[0]).toBe(local(9).toISOString());
      expect(slotStarts(usual.body).at(-1)).toBe(local(11).toISOString());

      const timeOff = await call('post', '/practitioner/availability/exceptions', token, {
        kind: 'time_off',
        startsAt: local(0).toISOString(),
        endsAt: local(24).toISOString(),
      });
      expect(timeOff.status).toBe(201);
      expect(slotStarts((await call('get', path)).body)).toEqual([]);

      const { id } = timeOff.body as { id: string };
      const removed = await call('delete', `/practitioner/availability/exceptions/${id}`, token);
      expect(removed.status).toBe(204);
      await call('post', '/practitioner/availability/exceptions', token, {
        kind: 'extra_hours',
        startsAt: local(18).toISOString(),
        endsAt: local(19).toISOString(),
      });
      expect(slotStarts((await call('get', path)).body).at(-1)).toBe(local(18).toISOString());
    });

    it('cannot be searched more than 31 days at a time', async () => {
      const { slug, serviceId } = await publishPractitioner();
      const from = indianMidnight(1);
      const response = await call(
        'get',
        slotsPath(slug, serviceId, from, new Date(from.getTime() + 32 * DAY_MS)),
      );
      expect(response.status).toBe(400);
    });
  });

  describe('who may do what', () => {
    it.each([
      ['get', '/practitioner/profile'],
      ['put', '/practitioner/profile'],
      ['post', '/practitioner/profile/publish'],
      ['get', '/practitioner/services'],
      ['post', '/practitioner/services'],
      ['put', '/practitioner/availability'],
      ['get', '/practitioner/availability/exceptions'],
      ['post', `/admin/practitioners/${randomUUID()}/suspend`],
    ] as const)('keeps clients and strangers out of %s %s', async (method, path) => {
      const { token } = await signIn('client');
      const asClient = await call(method, path, token);
      expect(asClient.status).toBe(403);
      expectErrorEnvelope(asClient.body, 'forbidden');
      const asStranger = await call(method, path);
      expect(asStranger.status).toBe(401);
      expectErrorEnvelope(asStranger.body, 'authentication_required');
    });

    it('requires MFA from practitioners', async () => {
      const identity = await fixtures.createIdentity({ roles: ['practitioner'] });
      const response = await call('get', '/practitioner/profile', await tokenFor(identity, 'aal1'));
      expect(response.status).toBe(403);
      expectErrorEnvelope(response.body, 'mfa_required');
    });

    it('answers 404 for another practitioner’s service and time off, changing nothing', async () => {
      const [owner, other] = await Promise.all([publishPractitioner(), publishPractitioner()]);
      const exception = await call('post', '/practitioner/availability/exceptions', owner.token, {
        kind: 'time_off',
        startsAt: indianMidnight(10).toISOString(),
        endsAt: indianMidnight(11).toISOString(),
      });
      const { id } = exception.body as { id: string };

      const service = await call(
        'patch',
        `/practitioner/services/${owner.serviceId}`,
        other.token,
        {
          priceMinor: 100,
        },
      );
      expect(service.status).toBe(404);
      const removal = await call(
        'delete',
        `/practitioner/availability/exceptions/${id}`,
        other.token,
      );
      expect(removal.status).toBe(404);

      expect((await call('get', '/practitioner/services', owner.token)).body).toMatchObject({
        items: [{ priceMinor: SERVICE.priceMinor }],
      });
      expect(
        (await call('get', '/practitioner/availability/exceptions', owner.token)).body,
      ).toMatchObject({ items: [{ id }] });
    });
  });

  describe('moderation', () => {
    it('hides a suspended practitioner until an admin reinstates them, audited once each', async () => {
      const { identity, token, slug } = await publishPractitioner();
      const { token: adminToken } = await signIn('admin');
      const path = `/admin/practitioners/${identity.userId}`;

      expect((await call('post', `${path}/suspend`, adminToken)).body).toEqual({
        userId: identity.userId,
        isSuspended: true,
      });
      await call('post', `${path}/suspend`, adminToken);
      expect((await call('get', `/practitioners/${slug}`)).status).toBe(404);
      const own = await call('post', '/practitioner/profile/publish', token);
      expect(own.body).toMatchObject({ status: 'published', isSuspended: true });
      expect((await call('get', `/practitioners/${slug}`)).status).toBe(404);

      await call('post', `${path}/reinstate`, adminToken);
      expect((await call('get', `/practitioners/${slug}`)).status).toBe(200);
      const events = await fixtures.auditEventsFor(identity.userId);
      expect(events.map(({ action }) => action)).toEqual([
        'admin.practitioner_suspended',
        'admin.practitioner_reinstated',
      ]);
    });

    it('hides the profile when the role is revoked, and does not republish it with the role', async () => {
      const { identity, slug } = await publishPractitioner();
      const { token: adminToken } = await signIn('admin');
      const rolePath = `/admin/users/${identity.userId}/roles/practitioner`;

      await call('delete', rolePath, adminToken);
      expect((await call('get', `/practitioners/${slug}`)).status).toBe(404);
      await call('put', rolePath, adminToken);
      expect((await call('get', `/practitioners/${slug}`)).status).toBe(404);
    });

    it('answers 404 for a user with no practitioner profile', async () => {
      const { token: adminToken } = await signIn('admin');
      const response = await call(
        'post',
        `/admin/practitioners/${randomUUID()}/suspend`,
        adminToken,
      );
      expect(response.status).toBe(404);
    });
  });

  it('never logs a meeting link, and erases everything with the identity', async () => {
    const { identity, slug } = await publishPractitioner();
    await fixtures.deleteUser(identity.userId);
    expect((await call('get', `/practitioners/${slug}`)).status).toBe(404);
    expect(testApp.logs()).not.toContain('meet.google.com');
  });
});
