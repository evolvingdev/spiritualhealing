import { randomBytes } from 'node:crypto';
import { Writable } from 'node:stream';
import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { AccessPolicy } from '@spiritualhealing/domain';
import { Logger } from 'nestjs-pino';
import { AppModule } from '../../src/app.module.js';
import { JWKS_KEY_RESOLVER } from '../../src/auth/access-token-verifier.js';
import { ACCESS_POLICY_PROVIDER } from '../../src/auth/permissions.guard.js';
import { configureApp } from '../../src/common/http/configure-app.js';
import { CLOCK } from '../../src/common/time/clock.js';
import { loadConfig } from '../../src/config/app-config.js';
import { EMAIL_SENDER } from '../../src/infrastructure/email/email-sender.js';
import { PAYMENT_PROVIDER } from '../../src/infrastructure/razorpay/payment-provider.js';
import { SUPABASE_AUTH } from '../../src/infrastructure/supabase-auth/supabase-auth.js';
import { FakeEmailSender } from './fake-email-sender.js';
import { FakePaymentProvider } from './fake-payment-provider.js';
import { FakeSupabaseAuth } from './fake-supabase-auth.js';
import { TestClock } from './test-clock.js';
import type { TokenSigner } from './token-signer.js';
import { TEST_SUPABASE_URL } from './token-signer.js';

export const TEST_PAYMENT_SETTINGS = {
  RAZORPAY_KEY_ID: 'rzp_test_key',
  RAZORPAY_KEY_SECRET: 'test-key-secret',
  RAZORPAY_WEBHOOK_SECRET: 'test-webhook-secret',
  PLATFORM_COMMISSION_PERCENT: '15',
} as const;

export interface TestAppOptions {
  readonly runtimeDatabaseUrl: string;
  readonly signer: TokenSigner;
  /** Replaces the production access policy, to exercise permissions production does not have yet. */
  readonly accessPolicy?: AccessPolicy<string>;
  /** Extra controllers mounted for a single test (e.g. to check the route coverage rule). */
  readonly extraControllers?: readonly Type[];
  /**
   * Runs background jobs in this app. Off by default: test files share one database, so a worker
   * would also pick up jobs that other files queued.
   */
  readonly isJobWorkerEnabled?: boolean;
}

export interface TestApp {
  readonly app: NestExpressApplication;
  readonly clock: TestClock;
  readonly supabaseAuth: FakeSupabaseAuth;
  readonly paymentProvider: FakePaymentProvider;
  readonly emailSender: FakeEmailSender;
  /** Everything the app logged, one JSON line per entry. */
  readonly logs: () => string;
  close(): Promise<void>;
}

/**
 * Builds the real application (same module, same HTTP setup) with only the external boundaries
 * swapped: Supabase's signing keys, Supabase Auth's user API, Razorpay's API, the email
 * provider, and the clock.
 */
export async function createTestApp(options: TestAppOptions): Promise<TestApp> {
  const config = loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'info',
    DATABASE_URL: options.runtimeDatabaseUrl,
    SUPABASE_URL: TEST_SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test-key',
    JOBS_WORKER_ENABLED: String(options.isJobWorkerEnabled ?? false),
    JOBS_DATABASE_POOL_MAX: '2',
    ...TEST_PAYMENT_SETTINGS,
    EMAIL_FROM: 'hello@spiriteal.test',
    EMAIL_MAILPIT_URL: 'http://mailpit.invalid',
    WEB_BASE_URL: 'https://app.spiriteal.test',
    FIELD_ENCRYPTION_LOCAL_KEY: randomBytes(32).toString('base64'),
  });
  const logLines: string[] = [];
  const logDestination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      logLines.push(chunk.toString('utf8'));
      callback();
    },
  });
  const clock = new TestClock();
  const supabaseAuth = new FakeSupabaseAuth();
  const paymentProvider = new FakePaymentProvider();
  const emailSender = new FakeEmailSender();

  let builder = Test.createTestingModule({
    imports: [AppModule.register({ config, logDestination })],
    controllers: [...(options.extraControllers ?? [])],
  })
    .overrideProvider(JWKS_KEY_RESOLVER)
    .useValue(options.signer.keyResolver)
    .overrideProvider(SUPABASE_AUTH)
    .useValue(supabaseAuth)
    .overrideProvider(PAYMENT_PROVIDER)
    .useValue(paymentProvider)
    .overrideProvider(EMAIL_SENDER)
    .useValue(emailSender)
    .overrideProvider(CLOCK)
    .useValue(clock);
  if (options.accessPolicy !== undefined) {
    builder = builder.overrideProvider(ACCESS_POLICY_PROVIDER).useValue(options.accessPolicy);
  }
  const moduleRef = await builder.compile();

  // Nest declares its options as a class but documents passing a plain object literal.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    rawBody: true,
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  configureApp(app, config);
  try {
    await app.init();
  } catch (error) {
    await app.close();
    throw error;
  }

  return {
    app,
    clock,
    supabaseAuth,
    paymentProvider,
    emailSender,
    logs: () => logLines.join(''),
    close: () => app.close(),
  };
}
