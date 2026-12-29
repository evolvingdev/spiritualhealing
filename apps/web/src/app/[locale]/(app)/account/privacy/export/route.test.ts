import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiFailure, UserQuery } from '@/lib/api/api-client';

const SITE = 'https://spiriteal.test';
const query = vi.fn<(request: { path: string }) => Promise<unknown>>();
vi.mock('@/config/server-env', () => ({ getServerEnv: () => ({ siteUrl: SITE }) }));
vi.mock('@/lib/api/api-client', () => ({
  createUserQuery: () => Promise.resolve(query as unknown as UserQuery),
}));
vi.mock('@/features/auth/route-redirects', () => ({
  localeOf: () => 'en-IN',
  redirectToPage: (_locale: string, path: string, search: Record<string, string>) =>
    Response.redirect(`${SITE}${path}?${new URLSearchParams(search).toString()}`, 303),
}));

const { POST } = await import('./route');

function post(origin: string | null): Promise<Response> {
  const request = new NextRequest(`${SITE}/account/privacy/export`, {
    method: 'POST',
    headers: origin === null ? {} : { origin },
  });
  return POST(request, { params: Promise.resolve({ locale: 'en-IN' }) });
}

function refuseWith(code: ApiFailure['code']): void {
  query.mockResolvedValue({ ok: false, status: 403, code, fieldErrors: {} });
}

describe('downloading one’s data', () => {
  afterEach(() => {
    query.mockReset();
  });

  it.each([null, 'https://evil.example', 'http://spiriteal.test'])(
    'refuses a request from %s without asking the API',
    async (origin) => {
      expect((await post(origin)).status).toBe(403);
      expect(query).not.toHaveBeenCalled();
    },
  );

  it('asks for a fresh sign-in on the page, not in the file', async () => {
    refuseWith('reauthentication_required');
    const response = await post(SITE);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(`${SITE}/account/privacy?notice=signInAgain`);
  });

  it('says so when the file cannot be prepared', async () => {
    refuseWith('service_unavailable');
    expect((await post(SITE)).headers.get('location')).toContain('notice=exportFailed');
  });

  it('answers with a file that no cache may keep', async () => {
    query.mockImplementation(({ path }) =>
      Promise.resolve({
        ok: true,
        data: { section: path.split('/').at(-1), items: [], nextCursor: null },
      }),
    );
    const response = await post(SITE);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-disposition')).toMatch(
      /^attachment; filename="spiriteal-data-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(await response.json()).toMatchObject({ account: [], journal: [] });
  });

  it('fails the download when a later part cannot be read', async () => {
    query.mockImplementation(({ path }) =>
      Promise.resolve(
        path.endsWith('/account')
          ? { ok: true, data: { section: 'account', items: [], nextCursor: null } }
          : { ok: false, status: 0, code: 'network_error', fieldErrors: {} },
      ),
    );
    await expect((await post(SITE)).text()).rejects.toThrow(/could not be read/);
  });
});
