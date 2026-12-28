import type { z } from 'zod';

/** IDs only, never personal or special-category data (ADR 0019): payloads are stored in clear. */
export type JobPayload = Readonly<Record<string, string>>;

/** A kind of background job. Producers and the handler share it, so payloads always match. */
export interface JobDefinition<Payload extends JobPayload> {
  /** Also the queue's name. Stable: jobs already queued are found by it. */
  readonly name: string;
  readonly payloadSchema: z.ZodType<Payload>;
}

/** Must be idempotent and re-check state when it runs: a job can run late, or more than once. */
export type JobHandler<Payload extends JobPayload> = (payload: Payload) => Promise<void>;
