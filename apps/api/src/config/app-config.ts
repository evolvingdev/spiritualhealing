import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const DEFAULT_PORT = 3001;
const DEFAULT_DATABASE_POOL_MAX = 10;
const DEFAULT_JOBS_DATABASE_POOL_MAX = 3;
const MAX_TRUSTED_PROXY_HOPS = 5;
const MAX_PUBLISHABLE_KEY_LENGTH = 2048;
const MAX_CREDENTIAL_LENGTH = 200;
const BASIS_POINTS_PER_PERCENT = 100;
const MAX_COMMISSION_PERCENT = 100;
const RAZORPAY_TEST_KEY_PREFIX = 'rzp_test_';
const LOCAL_ENCRYPTION_KEY_BYTES = 32;
const KMS_KEY_ARN_PATTERN = /^arn:aws:kms:([a-z]{2}-[a-z]+-\d):\d{12}:key\/[0-9a-f-]{36}$/;

const PAYMENT_VARIABLES = [
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'PLATFORM_COMMISSION_PERCENT',
] as const;

/** An empty line in an `.env` file means "not set". */
const optionalSetting = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const credentialSchema = z.string().max(MAX_CREDENTIAL_LENGTH).regex(/^\S+$/);

export type LogLevel = (typeof LOG_LEVELS)[number];
export type Environment = 'development' | 'test' | 'production';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_PORT),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(DEFAULT_DATABASE_POOL_MAX),
    SUPABASE_URL: z.url({ protocol: /^https?$/ }),
    // Public by design (it identifies the project, it grants nothing), but kept server-side so the
    // browser never talks to Supabase directly (ADR 0022).
    SUPABASE_PUBLISHABLE_KEY: z
      .string()
      .min(1)
      .max(MAX_PUBLISHABLE_KEY_LENGTH)
      .regex(/^[\w.-]+$/),
    RAZORPAY_KEY_ID: optionalSetting(credentialSchema),
    RAZORPAY_KEY_SECRET: optionalSetting(credentialSchema),
    RAZORPAY_WEBHOOK_SECRET: optionalSetting(credentialSchema),
    PLATFORM_COMMISSION_PERCENT: optionalSetting(
      z
        .string()
        .regex(/^\d{1,3}(\.\d{1,2})?$/)
        .transform(Number)
        .refine((percent) => percent <= MAX_COMMISSION_PERCENT, 'must be at most 100'),
    ),
    FIELD_ENCRYPTION_KMS_KEY_ARN: optionalSetting(z.string().regex(KMS_KEY_ARN_PATTERN)),
    FIELD_ENCRYPTION_LOCAL_KEY: optionalSetting(
      z
        .base64()
        .refine(
          (key) => Buffer.from(key, 'base64').length === LOCAL_ENCRYPTION_KEY_BYTES,
          'must be 32 bytes in base64',
        ),
    ),
    EMAIL_FROM: optionalSetting(z.email()),
    EMAIL_SES_REGION: optionalSetting(z.string().regex(/^[a-z]{2}-[a-z]+-\d$/)),
    EMAIL_MAILPIT_URL: optionalSetting(z.url({ protocol: /^http$/ })),
    WEB_BASE_URL: optionalSetting(z.url({ protocol: /^https?$/ })),
    JOBS_WORKER_ENABLED: z.stringbool().default(true),
    JOBS_DATABASE_POOL_MAX: z.coerce
      .number()
      .int()
      .min(1)
      .max(20)
      .default(DEFAULT_JOBS_DATABASE_POOL_MAX),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(MAX_TRUSTED_PROXY_HOPS).default(0),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === 'production' && !env.SUPABASE_URL.startsWith('https://')) {
      context.addIssue({
        code: 'custom',
        path: ['SUPABASE_URL'],
        message: 'must use https in production',
      });
    }
    // Both database drivers connect without TLS unless told to, and `require` skips the check of
    // who is at the other end.
    if (
      env.NODE_ENV === 'production' &&
      new URL(env.DATABASE_URL).searchParams.get('sslmode') !== 'verify-full'
    ) {
      context.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'must have sslmode=verify-full in production',
      });
    }
    if (env.NODE_ENV === 'production' && env.FIELD_ENCRYPTION_KMS_KEY_ARN === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['FIELD_ENCRYPTION_KMS_KEY_ARN'],
        message: 'is required in production',
      });
    }
    // A key in an environment variable has no rotation, audit trail or access policy (ADR 0020).
    if (
      env.FIELD_ENCRYPTION_LOCAL_KEY !== undefined &&
      (env.NODE_ENV === 'production' || env.FIELD_ENCRYPTION_KMS_KEY_ARN !== undefined)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['FIELD_ENCRYPTION_LOCAL_KEY'],
        message: 'is for local use only, without a KMS key',
      });
    }
    if (env.NODE_ENV === 'production') {
      for (const name of ['EMAIL_FROM', 'EMAIL_SES_REGION', 'WEB_BASE_URL'] as const) {
        if (env[name] === undefined) {
          context.addIssue({ code: 'custom', path: [name], message: 'is required in production' });
        }
      }
      if (env.EMAIL_MAILPIT_URL !== undefined) {
        context.addIssue({
          code: 'custom',
          path: ['EMAIL_MAILPIT_URL'],
          message: 'is for local use only',
        });
      }
      if (env.WEB_BASE_URL?.startsWith('https://') === false) {
        context.addIssue({
          code: 'custom',
          path: ['WEB_BASE_URL'],
          message: 'must use https in production',
        });
      }
    }
    // All or none: half-configured payments would fail only once someone tries to pay.
    const missing = PAYMENT_VARIABLES.filter((name) => env[name] === undefined);
    const isPaymentConfigRequired =
      env.NODE_ENV === 'production' || missing.length < PAYMENT_VARIABLES.length;
    if (isPaymentConfigRequired) {
      for (const name of missing) {
        context.addIssue({ code: 'custom', path: [name], message: 'is required for payments' });
      }
    }
    if (
      env.NODE_ENV === 'production' &&
      env.RAZORPAY_KEY_ID?.startsWith(RAZORPAY_TEST_KEY_PREFIX) === true
    ) {
      context.addIssue({
        code: 'custom',
        path: ['RAZORPAY_KEY_ID'],
        message: 'must be a live key in production',
      });
    }
  });

export interface SupabaseConfig {
  /** Base URL of Supabase Auth (`<project>/auth/v1`), also the access-token issuer. */
  readonly authUrl: string;
  readonly issuer: string;
  readonly jwksUrl: string;
  readonly publishableKey: string;
}

export interface PaymentsConfig {
  /** Public: the browser needs it to open the checkout. */
  readonly keyId: string;
  readonly keySecret: string;
  readonly webhookSecret: string;
  /** Our share of each payment, in basis points. */
  readonly commissionBps: number;
}

/** AWS KMS in production; a key from the environment is for local use and tests only. */
export type EncryptionConfig =
  | { readonly kind: 'kms'; readonly keyArn: string; readonly region: string }
  | { readonly kind: 'local'; readonly key: Buffer };

/** Amazon SES in production; the local stack's Mailpit in development. */
export type EmailConfig = {
  readonly from: string;
  /** The web app's public origin, for links. */
  readonly webBaseUrl: string;
} & (
  | { readonly kind: 'ses'; readonly region: string }
  | { readonly kind: 'mailpit'; readonly url: string }
);

export interface JobsConfig {
  /** When false the instance still queues jobs, but leaves running them to other instances. */
  readonly isWorkerEnabled: boolean;
  /** pg-boss keeps its own pool, on top of `database.maxConnections`. */
  readonly maxConnections: number;
}

export interface AppConfig {
  readonly environment: Environment;
  readonly port: number;
  readonly logLevel: LogLevel;
  readonly database: { readonly url: string; readonly maxConnections: number };
  readonly jobs: JobsConfig;
  /** Null when payments are not set up, which only development and tests allow. */
  readonly payments: PaymentsConfig | null;
  /** Null when not set up, which only development and tests allow: sensitive fields are then off. */
  readonly encryption: EncryptionConfig | null;
  /** Null when not set up, which only development and tests allow: no emails are sent. */
  readonly email: EmailConfig | null;
  readonly supabase: SupabaseConfig;
  readonly trustProxyHops: number;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

export class ConfigError extends Error {}

/**
 * Validates the environment once at startup and fails fast. Messages name the variable and the
 * problem only, never the value, because values include credentials.
 */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`,
    );
    throw new ConfigError(`Invalid configuration:\n  ${problems.join('\n  ')}`);
  }
  const parsed = result.data;
  const authUrl = `${parsed.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1`;
  return {
    environment: parsed.NODE_ENV,
    port: parsed.PORT,
    logLevel: parsed.LOG_LEVEL,
    database: { url: parsed.DATABASE_URL, maxConnections: parsed.DATABASE_POOL_MAX },
    jobs: {
      isWorkerEnabled: parsed.JOBS_WORKER_ENABLED,
      maxConnections: parsed.JOBS_DATABASE_POOL_MAX,
    },
    payments: toPaymentsConfig(parsed),
    encryption: toEncryptionConfig(parsed),
    email: toEmailConfig(parsed),
    supabase: {
      authUrl,
      issuer: authUrl,
      jwksUrl: `${authUrl}/.well-known/jwks.json`,
      publishableKey: parsed.SUPABASE_PUBLISHABLE_KEY,
    },
    trustProxyHops: parsed.TRUST_PROXY_HOPS,
  };
}

function toPaymentsConfig({
  RAZORPAY_KEY_ID: keyId,
  RAZORPAY_KEY_SECRET: keySecret,
  RAZORPAY_WEBHOOK_SECRET: webhookSecret,
  PLATFORM_COMMISSION_PERCENT: commissionPercent,
}: z.infer<typeof envSchema>): PaymentsConfig | null {
  if (
    keyId === undefined ||
    keySecret === undefined ||
    webhookSecret === undefined ||
    commissionPercent === undefined
  ) {
    return null;
  }
  return {
    keyId,
    keySecret,
    webhookSecret,
    commissionBps: Math.round(commissionPercent * BASIS_POINTS_PER_PERCENT),
  };
}

function toEncryptionConfig({
  FIELD_ENCRYPTION_KMS_KEY_ARN: keyArn,
  FIELD_ENCRYPTION_LOCAL_KEY: localKey,
}: z.infer<typeof envSchema>): EncryptionConfig | null {
  const region = keyArn === undefined ? undefined : KMS_KEY_ARN_PATTERN.exec(keyArn)?.[1];
  if (keyArn !== undefined && region !== undefined) {
    return { kind: 'kms', keyArn, region };
  }
  return localKey === undefined ? null : { kind: 'local', key: Buffer.from(localKey, 'base64') };
}

function toEmailConfig({
  EMAIL_FROM: from,
  EMAIL_SES_REGION: region,
  EMAIL_MAILPIT_URL: url,
  WEB_BASE_URL: webBaseUrl,
}: z.infer<typeof envSchema>): EmailConfig | null {
  if (from === undefined || webBaseUrl === undefined) {
    return null;
  }
  if (region !== undefined) {
    return { kind: 'ses', region, from, webBaseUrl };
  }
  return url === undefined ? null : { kind: 'mailpit', url, from, webBaseUrl };
}
