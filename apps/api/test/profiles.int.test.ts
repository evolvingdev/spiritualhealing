import type { Server } from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { expectErrorEnvelope } from './support/error-envelope.js';
import { IdentityFixtures, type TestIdentity } from './support/identity-fixtures.js';
import { createTestApp, type TestApp } from './support/test-app.js';
import { createTokenSigner, type TokenSigner } from './support/token-signer.js';

const PATH = '/api/v1/me/profile';
const RATE_LIMIT_PER_MINUTE = 30;

describe('the caller’s profile (API)', () => {
  let signer: TokenSigner;
  let fixtures: IdentityFixtures;
  let testApp: TestApp;

  const server = (): Server => testApp.app.getHttpServer();
  const tokenFor = (identity: TestIdentity): Promise<string> => signer.signAccessToken(identity);
  const read = async (token: string) =>
    request(server()).get(PATH).set('Authorization', `Bearer ${token}`);
  const change = async (token: string, body: object) =>
    request(server()).patch(PATH).set('Authorization', `Bearer ${token}`).send(body);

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

  it('starts empty, then keeps each field as it is provided', async () => {
    const token = await tokenFor(await fixtures.createIdentity({ roles: ['client'] }));
    const empty = await read(token);
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ displayName: null, timeZone: null, locale: null });

    const named = await change(token, { displayName: ' Asha Rao ' });
    expect(named.status).toBe(200);
    expect(named.body).toEqual({ displayName: 'Asha Rao', timeZone: null, locale: null });

    await change(token, { timeZone: 'Asia/Calcutta', locale: 'hi-IN' });
    const saved = await read(token);
    expect(saved.body).toEqual({
      displayName: 'Asha Rao',
      timeZone: 'Asia/Kolkata',
      locale: 'hi-IN',
    });
  });

  it('never reads or changes another person’s profile', async () => {
    const [asha, ravi] = await Promise.all([
      fixtures.createIdentity({ roles: ['client'] }),
      fixtures.createIdentity({ roles: ['client'] }),
    ]);
    const [ashaToken, raviToken] = await Promise.all([tokenFor(asha), tokenFor(ravi)]);
    await change(ashaToken, { displayName: 'Asha' });

    const takeover = await change(raviToken, { displayName: 'Ravi', userId: asha.userId });
    expect(takeover.status).toBe(400);
    expectErrorEnvelope(takeover.body, 'validation_error');

    await change(raviToken, { displayName: 'Ravi' });
    expect((await read(ashaToken)).body).toMatchObject({ displayName: 'Asha' });
  });

  it.each([
    ['no field', {}],
    ['markup in the name', { displayName: '<script>x</script>' }],
    ['a fixed offset instead of a time zone', { timeZone: '+05:30' }],
    ['an unsupported language', { locale: 'fr-FR' }],
  ])('rejects %s', async (_case, body) => {
    const token = await tokenFor(await fixtures.createIdentity({ roles: ['client'] }));
    const response = await change(token, body);
    expect(response.status).toBe(400);
    expectErrorEnvelope(response.body, 'validation_error');
  });

  it('requires a signed-in caller', async () => {
    const response = await request(server()).get(PATH);
    expect(response.status).toBe(401);
    expectErrorEnvelope(response.body, 'authentication_required');
  });

  it('requires a practitioner to complete MFA first', async () => {
    const token = await tokenFor(await fixtures.createIdentity({ roles: ['practitioner'] }));
    const response = await read(token);
    expect(response.status).toBe(403);
    expectErrorEnvelope(response.body, 'mfa_required');
  });

  it('collects nothing until the policies are accepted', async () => {
    const token = await tokenFor(await fixtures.createIdentity({ hasAcceptedPolicies: false }));
    const response = await change(token, { displayName: 'Asha' });
    expect(response.status).toBe(403);
    expectErrorEnvelope(response.body, 'policy_acceptance_required');
  });

  it('limits how often one account can change its profile', async () => {
    const token = await tokenFor(await fixtures.createIdentity({ roles: ['client'] }));
    for (let attempt = 0; attempt < RATE_LIMIT_PER_MINUTE; attempt += 1) {
      expect((await change(token, { locale: 'en-IN' })).status).toBe(200);
    }
    const limited = await change(token, { locale: 'en-IN' });
    expect(limited.status).toBe(429);
    expectErrorEnvelope(limited.body, 'rate_limited');
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('is erased with the identity, and names are never logged', async () => {
    const identity = await fixtures.createIdentity({ roles: ['client'] });
    await change(await tokenFor(identity), { displayName: 'Unmistakable Name' });
    expect(await fixtures.hasProfile(identity.userId)).toBe(true);

    await fixtures.deleteUser(identity.userId);
    expect(await fixtures.hasProfile(identity.userId)).toBe(false);
    expect(testApp.logs()).not.toContain('Unmistakable');
  });
});
