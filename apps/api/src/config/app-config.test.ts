import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './app-config.js';

const VALID_ENV = {
  NODE_ENV: 'production',
  DATABASE_URL:
    'postgres://app_runtime:not-a-real-secret@db.example.test:6543/postgres?sslmode=verify-full',
  SUPABASE_URL: 'https://project-ref.supabase.co/',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example-key',
  RAZORPAY_KEY_ID: 'rzp_live_example',
  RAZORPAY_KEY_SECRET: 'not-a-real-key-secret',
  RAZORPAY_WEBHOOK_SECRET: 'not-a-real-webhook-secret',
  PLATFORM_COMMISSION_PERCENT: '12.5',
  FIELD_ENCRYPTION_KMS_KEY_ARN:
    'arn:aws:kms:ap-south-1:123456789012:key/3f2b8c1e-7d4a-4b6e-9c1f-2a5d8e7b9c01',
  EMAIL_FROM: 'hello@spiriteal.example',
  EMAIL_SES_REGION: 'ap-south-1',
  WEB_BASE_URL: 'https://app.spiriteal.example',
};
const LOCAL_KEY = Buffer.alloc(32, 7).toString('base64');

describe('loadConfig', () => {
  it('derives the Supabase issuer and JWKS URL and applies defaults', () => {
    const config = loadConfig(VALID_ENV);
    expect(config.supabase).toEqual({
      authUrl: 'https://project-ref.supabase.co/auth/v1',
      issuer: 'https://project-ref.supabase.co/auth/v1',
      jwksUrl: 'https://project-ref.supabase.co/auth/v1/.well-known/jwks.json',
      publishableKey: 'sb_publishable_example-key',
    });
    expect(config.port).toBe(3001);
    expect(config.trustProxyHops).toBe(0);
    expect(config.jobs).toEqual({ isWorkerEnabled: true, maxConnections: 3 });
  });

  it('lets an instance leave background jobs to others', () => {
    const config = loadConfig({ ...VALID_ENV, JOBS_WORKER_ENABLED: 'false' });
    expect(config.jobs.isWorkerEnabled).toBe(false);
  });

  it('rejects a worker setting that is not a boolean, rather than guessing', () => {
    expect(() => loadConfig({ ...VALID_ENV, JOBS_WORKER_ENABLED: 'maybe' })).toThrow(
      /JOBS_WORKER_ENABLED/,
    );
  });

  it('reads the commission as basis points', () => {
    expect(loadConfig(VALID_ENV).payments).toEqual({
      keyId: 'rzp_live_example',
      keySecret: 'not-a-real-key-secret',
      webhookSecret: 'not-a-real-webhook-secret',
      commissionBps: 1250,
    });
  });

  it('starts without payments in development, but never in production or half set up', () => {
    const { NODE_ENV, DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = VALID_ENV;
    const withoutPayments = { DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY };
    const development = { ...withoutPayments, NODE_ENV: 'development', RAZORPAY_KEY_ID: '' };
    expect(loadConfig(development).payments).toBeNull();
    expect(() => loadConfig({ ...withoutPayments, NODE_ENV })).toThrow(
      /RAZORPAY_KEY_ID[\s\S]*RAZORPAY_KEY_SECRET[\s\S]*PLATFORM_COMMISSION_PERCENT/,
    );
    expect(() => loadConfig({ ...development, RAZORPAY_KEY_ID: 'rzp_test_x' })).toThrow(
      /RAZORPAY_KEY_SECRET: is required/,
    );
  });

  it.each([
    [
      'an unencrypted database connection in production',
      { DATABASE_URL: 'postgres://app_runtime:x@db.example.test:6543/postgres' },
    ],
    [
      'a database connection that is encrypted but not verified',
      { DATABASE_URL: 'postgres://app_runtime:x@db.example.test:6543/postgres?sslmode=require' },
    ],
    ['a test key in production', { RAZORPAY_KEY_ID: 'rzp_test_example' }],
    ['production without email', { EMAIL_SES_REGION: '' }],
    ['the local mail catcher in production', { EMAIL_MAILPIT_URL: 'http://127.0.0.1:55324' }],
    ['plain http links in production', { WEB_BASE_URL: 'http://app.spiriteal.example' }],
    ['production without KMS', { FIELD_ENCRYPTION_KMS_KEY_ARN: '' }],
    ['a local encryption key in production', { FIELD_ENCRYPTION_LOCAL_KEY: LOCAL_KEY }],
    ['something that is not a KMS key', { FIELD_ENCRYPTION_KMS_KEY_ARN: 'alias/spiriteal' }],
    ['a commission over 100%', { PLATFORM_COMMISSION_PERCENT: '100.01' }],
    ['a commission that is not a number', { PLATFORM_COMMISSION_PERCENT: '15%' }],
  ])('rejects %s', (_case, change) => {
    expect(() => loadConfig({ ...VALID_ENV, ...change })).toThrow(ConfigError);
  });

  it('uses KMS in the key’s own region, or a local key outside production', () => {
    expect(loadConfig(VALID_ENV).encryption).toEqual({
      kind: 'kms',
      keyArn: VALID_ENV.FIELD_ENCRYPTION_KMS_KEY_ARN,
      region: 'ap-south-1',
    });
    const development = {
      ...VALID_ENV,
      NODE_ENV: 'development',
      FIELD_ENCRYPTION_KMS_KEY_ARN: '',
    };
    expect(loadConfig(development).encryption).toBeNull();
    expect(
      loadConfig({ ...development, FIELD_ENCRYPTION_LOCAL_KEY: LOCAL_KEY }).encryption,
    ).toMatchObject({ kind: 'local' });
    const tooShort = Buffer.alloc(16).toString('base64');
    expect(() => loadConfig({ ...development, FIELD_ENCRYPTION_LOCAL_KEY: tooShort })).toThrow(
      /FIELD_ENCRYPTION_LOCAL_KEY: must be 32 bytes/,
    );
  });

  it('sends email through SES, or the local mail catcher outside production', () => {
    expect(loadConfig(VALID_ENV).email).toEqual({
      kind: 'ses',
      region: 'ap-south-1',
      from: 'hello@spiriteal.example',
      webBaseUrl: 'https://app.spiriteal.example',
    });
    const development = { ...VALID_ENV, NODE_ENV: 'development', EMAIL_SES_REGION: '' };
    expect(loadConfig(development).email).toBeNull();
    const mailpit = { ...development, EMAIL_MAILPIT_URL: 'http://127.0.0.1:55324' };
    expect(loadConfig(mailpit).email).toMatchObject({ kind: 'mailpit' });
  });

  it('fails fast and names every missing variable', () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({})).toThrow(
      /NODE_ENV[\s\S]*DATABASE_URL[\s\S]*SUPABASE_URL[\s\S]*SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it('never includes configuration values in the error, because they hold credentials', () => {
    const env = { ...VALID_ENV, DATABASE_POOL_MAX: 'not-a-number' };
    const error = captureError(() => loadConfig(env));
    expect(error.message).toContain('DATABASE_POOL_MAX');
    expect(error.message).not.toContain('not-a-real-secret');
  });

  it('rejects a non-https Supabase URL in production', () => {
    expect(() => loadConfig({ ...VALID_ENV, SUPABASE_URL: 'http://localhost:54321' })).toThrow(
      /SUPABASE_URL: must use https in production/,
    );
  });

  it('allows a local http Supabase URL outside production', () => {
    const config = loadConfig({
      ...VALID_ENV,
      NODE_ENV: 'development',
      SUPABASE_URL: 'http://127.0.0.1:54321',
    });
    expect(config.supabase.issuer).toBe('http://127.0.0.1:54321/auth/v1');
  });

  it('rejects a publishable key with unexpected characters', () => {
    expect(() => loadConfig({ ...VALID_ENV, SUPABASE_PUBLISHABLE_KEY: 'key with spaces' })).toThrow(
      /SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it('rejects a non-Postgres database URL', () => {
    expect(() => loadConfig({ ...VALID_ENV, DATABASE_URL: 'mysql://db.example.test/app' })).toThrow(
      /DATABASE_URL/,
    );
  });
});

function captureError(action: () => unknown): Error {
  try {
    action();
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
  }
  throw new Error('Expected the action to throw an Error');
}
