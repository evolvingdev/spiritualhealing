import {
  errorEnvelopeSchema,
  IDEMPOTENCY_KEY_HEADER,
  type ErrorCode,
} from '@spiritualhealing/shared';
import { headers } from 'next/headers';
import type { z } from 'zod';
import { getServerEnv } from '@/config/server-env';
import { readClientIp } from '@/lib/security/client-ip';
import { createSupabaseServerClient, getAccessToken } from '@/lib/supabase/server-client';

const REQUEST_TIMEOUT_MS = 10_000;
const API_PATH_PREFIX = '/api/v1';

export type ApiErrorCode = ErrorCode | 'network_error';

export interface ApiFailure {
  readonly ok: false;
  readonly status: number;
  /** A stable API error code, or `network_error` when the API could not be reached. */
  readonly code: ApiErrorCode;
  readonly fieldErrors: Readonly<Record<string, string>>;
}

export type ApiResult<T> = { readonly ok: true; readonly data: T } | ApiFailure;

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface ApiRequest {
  readonly method: Method;
  readonly path: string;
  readonly body?: unknown;
  /** Sent with requests that create something, so that a repeat never creates it twice. */
  readonly idempotencyKey?: string;
}

type WithResponse<T> = ApiRequest & { readonly responseSchema: z.ZodType<T> };

/**
 * A request as the signed-in user, whose response body is validated (CLAUDE.md: validate API data
 * at the boundary).
 */
export async function queryApi<T>(request: WithResponse<T>): Promise<ApiResult<T>> {
  return readResult(await sendAsUser(request), request.responseSchema);
}

/** A read of something anyone may see. It never carries the visitor's session. */
export async function queryPublicApi<T>(
  request: { readonly path: string } & { readonly responseSchema: z.ZodType<T> },
): Promise<ApiResult<T>> {
  return readResult(
    await send(
      { method: 'GET', path: request.path },
      { accessToken: null, clientIp: readClientIp(await headers()) },
    ),
    request.responseSchema,
  );
}

/** A request answered with no content (204 / 202). */
export async function commandApi(request: ApiRequest): Promise<ApiResult<null>> {
  const response = await sendAsUser(request);
  if (!(response instanceof Response)) {
    return response;
  }
  return response.ok
    ? { ok: true, data: null }
    : toFailure(response.status, await readJson(response));
}

const SIGNED_OUT: ApiFailure = {
  ok: false,
  status: 401,
  code: 'authentication_required',
  fieldErrors: {},
};

async function sendAsUser(request: ApiRequest): Promise<Response | ApiFailure> {
  const caller = await identifyCaller();
  return caller === null ? SIGNED_OUT : send(request, caller);
}

interface Caller {
  readonly accessToken: string | null;
  /** Forwarded for the API's rate limits. */
  readonly clientIp: string;
}

async function identifyCaller(): Promise<Caller | null> {
  const accessToken = await getAccessToken(await createSupabaseServerClient());
  return accessToken === null ? null : { accessToken, clientIp: readClientIp(await headers()) };
}

export type UserQuery = <T>(request: WithResponse<T>) => Promise<ApiResult<T>>;

/**
 * `queryApi` for work that goes on after the response has begun, such as a long download: by then
 * the request's cookies and headers can no longer be read, so they are read here, once.
 */
export async function createUserQuery(): Promise<UserQuery> {
  const caller = await identifyCaller();
  return async (request) =>
    caller === null ? SIGNED_OUT : readResult(await send(request, caller), request.responseSchema);
}

/**
 * Calls our API from the Next.js server; the browser never calls it itself. A fresh correlation
 * ID ties both servers' logs together.
 */
async function send(
  request: ApiRequest,
  { accessToken, clientIp }: Caller,
): Promise<Response | ApiFailure> {
  try {
    return await fetch(`${getServerEnv().apiInternalUrl}${API_PATH_PREFIX}${request.path}`, {
      method: request.method,
      headers: {
        Accept: 'application/json',
        'X-Request-Id': crypto.randomUUID(),
        'X-Forwarded-For': clientIp,
        ...(accessToken === null ? {} : { Authorization: `Bearer ${accessToken}` }),
        ...(request.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(request.idempotencyKey === undefined
          ? {}
          : { [IDEMPOTENCY_KEY_HEADER]: request.idempotencyKey }),
      },
      body: request.body === undefined ? null : JSON.stringify(request.body),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, status: 0, code: 'network_error', fieldErrors: {} };
  }
}

async function readResult<T>(
  response: Response | ApiFailure,
  responseSchema: z.ZodType<T>,
): Promise<ApiResult<T>> {
  if (!(response instanceof Response)) {
    return response;
  }
  if (!response.ok) {
    return toFailure(response.status, await readJson(response));
  }
  const parsed = responseSchema.safeParse(await readJson(response));
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, status: response.status, code: 'internal_error', fieldErrors: {} };
}

export function toFailure(status: number, body: unknown): ApiFailure {
  const envelope = errorEnvelopeSchema.safeParse(body);
  if (!envelope.success) {
    return { ok: false, status, code: 'internal_error', fieldErrors: {} };
  }
  const { code, details = [] } = envelope.data.error;
  return {
    ok: false,
    status,
    code,
    fieldErrors: Object.fromEntries(details.map(({ path, message }) => [path, message])),
  };
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === '') {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
