import type { Server } from 'node:http';
import type { Role } from '@spiritualhealing/domain';
import {
  CURRENT_CONSENT_VERSIONS,
  type ClientBooking,
  type ConsentPurposeDto,
} from '@spiritualhealing/shared';
import request, { type Response } from 'supertest';
import { expect } from 'vitest';
import { IdentityFixtures, type TestIdentity } from './identity-fixtures.js';
import { createTestApp, type TestApp, type TestAppOptions } from './test-app.js';
import { createTokenSigner, type TokenSigner } from './token-signer.js';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const HOUR_MS = 60 * 60 * 1000;
export const MEETING_URL = 'https://meet.google.com/abc-defg-hij';

export const PROFILE = {
  displayName: 'Asha Rao',
  headline: 'Meditation guide',
  bio: 'Twenty years of quiet practice.',
  languages: ['en', 'hi'],
  specialities: ['Meditation'],
  timeZone: 'Asia/Kolkata',
  meetingUrl: MEETING_URL,
};
export const SERVICE = {
  title: 'Guided meditation',
  description: 'One to one.',
  durationMinutes: 60,
  bufferMinutes: 15,
  priceMinor: 150_000,
};
/** 09:00 to 12:00 in India, every day. */
export const EVERY_DAY = {
  weeklyHours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start: '09:00', end: '12:00' })),
};

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface SignedIn {
  readonly identity: TestIdentity;
  readonly token: string;
}

export interface PublishedPractitioner extends SignedIn {
  readonly slug: string;
  readonly serviceId: string;
}

export type HarnessOptions = Omit<TestAppOptions, 'signer' | 'runtimeDatabaseUrl'>;

/** The running API, called over HTTP by synthetic people. */
export class ApiHarness {
  private constructor(
    readonly testApp: TestApp,
    readonly fixtures: IdentityFixtures,
    private readonly signer: TokenSigner,
  ) {}

  static async start(
    urls: { readonly runtime: string; readonly fixtures: string },
    options: HarnessOptions = {},
  ): Promise<ApiHarness> {
    const signer = await createTokenSigner();
    const testApp = await createTestApp({ ...options, runtimeDatabaseUrl: urls.runtime, signer });
    return new ApiHarness(testApp, new IdentityFixtures(urls.fixtures), signer);
  }

  async stop(): Promise<void> {
    await this.testApp.close();
    await this.fixtures.close();
  }

  readonly call = async (
    method: Method,
    path: string,
    token?: string,
    body?: object,
    headers: Readonly<Record<string, string>> = {},
  ): Promise<Response> => {
    const server: Server = this.testApp.app.getHttpServer();
    const pending = request(server)[method](`/api/v1${path}`).set(headers);
    if (token !== undefined) {
      pending.set('Authorization', `Bearer ${token}`);
    }
    return body === undefined ? pending : pending.send(body);
  };

  readonly tokenFor = (identity: TestIdentity, aal: 'aal1' | 'aal2' = 'aal2'): Promise<string> =>
    this.signer.signAccessToken({ ...identity, aal });

  readonly signIn = async (role: Role): Promise<SignedIn> => {
    const identity = await this.fixtures.createIdentity({ roles: [role] });
    return { identity, token: await this.tokenFor(identity) };
  };

  /** A client who has filled in the profile that booking needs. */
  readonly readyClient = async (displayName = 'Ravi Kumar'): Promise<SignedIn> => {
    const client = await this.signIn('client');
    const saved = await this.call('patch', '/me/profile', client.token, {
      displayName,
      timeZone: 'Asia/Kolkata',
    });
    expect(saved.status).toBe(200);
    return client;
  };

  /** A practitioner clients can find and book. */
  readonly publishPractitioner = async (profile: object = {}): Promise<PublishedPractitioner> => {
    const { identity, token } = await this.signIn('practitioner');
    await this.call('put', '/practitioner/profile', token, { ...PROFILE, ...profile });
    const service = await this.call('post', '/practitioner/services', token, SERVICE);
    await this.call('put', '/practitioner/availability', token, EVERY_DAY);
    const published = await this.call('post', '/practitioner/profile/publish', token);
    expect(published.status).toBe(200);
    const { slug } = published.body as { slug: string };
    return { identity, token, slug, serviceId: (service.body as { id: string }).id };
  };

  readonly giveConsent = async (token: string, purpose: ConsentPurposeDto): Promise<void> => {
    const version = CURRENT_CONSENT_VERSIONS[purpose];
    const granted = await this.call('put', `/me/consents/${purpose}`, token, { version });
    expect(granted.status).toBe(204);
  };

  /** Cancels as the web app does: saying what the client was told would happen. */
  readonly cancelOwn = async (path: string, token: string): Promise<Response> => {
    const booking = (await this.call('get', path, token)).body as ClientBooking;
    const isRefundable =
      booking.status === 'confirmed' &&
      this.testApp.clock.now() <= new Date(booking.freeCancellationUntil);
    return this.call('post', `${path}/cancel`, token, {
      expectedStatus: booking.status === 'pending_payment' ? 'pending_payment' : 'confirmed',
      expectedRefundMinor: isRefundable ? booking.priceMinor : 0,
    });
  };

  /** `hour` o'clock in India, on the UTC date `days` from now. */
  readonly indianTime = (days: number, hour = 0): Date => {
    const now = this.testApp.clock.now().getTime();
    const date = new Date(now + days * DAY_MS).toISOString().slice(0, 10);
    return new Date(new Date(`${date}T00:00:00+05:30`).getTime() + hour * HOUR_MS);
  };

  readonly slotStarts = async (
    { slug, serviceId }: PublishedPractitioner,
    from: Date,
    to: Date,
  ): Promise<string[]> => {
    const response = await this.call(
      'get',
      `/practitioners/${slug}/services/${serviceId}/slots?from=${from.toISOString()}&to=${to.toISOString()}`,
    );
    expect(response.status).toBe(200);
    return (response.body as { slots: { startsAt: string }[] }).slots.map(
      ({ startsAt }) => startsAt,
    );
  };
}
