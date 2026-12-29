import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const getAccessToken = vi.fn<() => Promise<string | null>>();

vi.mock('next/headers', () => ({
  headers: () => Promise.resolve(new Headers({ 'x-forwarded-for': '203.0.113.7' })),
}));
vi.mock('@/config/server-env', () => ({
  getServerEnv: () => ({ apiInternalUrl: 'http://api.test', isProduction: false }),
}));
vi.mock('@/lib/supabase/server-client', () => ({
  createSupabaseServerClient: () => Promise.resolve({}),
  getAccessToken: () => getAccessToken(),
}));

const { commandApi, queryApi, queryPublicApi, toFailure } = await import('./api-client');

const responseSchema = z.strictObject({ name: z.string() });
const fetchMock = vi.fn<typeof fetch>();

function sentRequest(): { url: string; method: string | undefined; headers: Headers } {
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return {
    url: typeof url === 'string' ? url : '',
    method: init?.method,
    headers: new Headers(init?.headers),
  };
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ name: 'Asha' })));
  getAccessToken.mockResolvedValue('a-token');
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  getAccessToken.mockReset();
});

describe('queryApi', () => {
  it('sends the signed-in user’s token and returns the validated body', async () => {
    const result = await queryApi({ method: 'GET', path: '/me', responseSchema });
    expect(result).toEqual({ ok: true, data: { name: 'Asha' } });
    expect(sentRequest().url).toBe('http://api.test/api/v1/me');
    expect(sentRequest().headers.get('authorization')).toBe('Bearer a-token');
    expect(sentRequest().headers.has('idempotency-key')).toBe(false);
  });

  it('does not call the API without a session', async () => {
    getAccessToken.mockResolvedValue(null);
    expect(await queryApi({ method: 'GET', path: '/me', responseSchema })).toMatchObject({
      ok: false,
      code: 'authentication_required',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a body that breaks the contract', async () => {
    fetchMock.mockResolvedValue(Response.json({ name: 'Asha', extra: true }));
    expect(await queryApi({ method: 'GET', path: '/me', responseSchema })).toMatchObject({
      ok: false,
      code: 'internal_error',
    });
  });

  it('reports an unreachable API', async () => {
    fetchMock.mockRejectedValue(new TypeError('connect ECONNREFUSED'));
    expect(await queryApi({ method: 'GET', path: '/me', responseSchema })).toMatchObject({
      ok: false,
      code: 'network_error',
    });
  });
});

describe('queryPublicApi', () => {
  it('works without a session, and never sends one', async () => {
    const result = await queryPublicApi({ path: '/practitioners', responseSchema });
    expect(result.ok).toBe(true);
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(sentRequest().method).toBe('GET');
    expect(sentRequest().headers.has('authorization')).toBe(false);
  });
});

describe('commandApi', () => {
  it('sends the idempotency key it is given', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const idempotencyKey = crypto.randomUUID();
    const result = await commandApi({ method: 'PATCH', path: '/x', body: {}, idempotencyKey });
    expect(result).toEqual({ ok: true, data: null });
    expect(sentRequest().method).toBe('PATCH');
    expect(sentRequest().headers.get('idempotency-key')).toBe(idempotencyKey);
  });
});

describe('toFailure', () => {
  it('reads the stable code and field details from the API envelope', () => {
    const failure = toFailure(400, {
      error: {
        code: 'validation_error',
        message: 'The request is invalid.',
        details: [{ path: 'password', message: 'too_short' }],
        correlationId: '6f1c1a52-1f6a-4f43-9d1e-6a1d2a8c1b11',
      },
    });
    expect(failure).toEqual({
      ok: false,
      status: 400,
      code: 'validation_error',
      fieldErrors: { password: 'too_short' },
    });
  });

  it('treats anything that is not our envelope as an internal error', () => {
    expect(toFailure(502, '<html>Bad gateway</html>')).toMatchObject({ code: 'internal_error' });
    expect(toFailure(500, { error: { code: 'made_up' } })).toMatchObject({
      code: 'internal_error',
    });
  });
});
