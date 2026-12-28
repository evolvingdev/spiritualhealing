import {
  Inject,
  Injectable,
  Logger,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Database } from '@spiritualhealing/db';
import { sql } from 'drizzle-orm';
import { fromDrizzle, PgBoss, type JobWithMetadata } from 'pg-boss';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import type { JobDefinition, JobHandler, JobPayload } from './job-definition.js';

const JOB_SCHEMA = 'pgboss';
const POLLING_INTERVAL_SECONDS = 2;
const STOP_TIMEOUT_MS = 10_000;
const DEAD_LETTER_SUFFIX = '.dead';
const SCHEDULE_TIME_ZONE = 'Asia/Kolkata';

/** Backoff doubles from 30 s up to an hour; after the last retry the job goes to the dead letters. */
const RETRY_POLICY = {
  retryLimit: 5,
  retryDelay: 30,
  retryBackoff: true,
  retryDelayMax: 3600,
  expireInSeconds: 60,
} as const;

/** The database, or (normally) the transaction whose changes the job belongs to. */
export type JobExecutor = Pick<Database, 'execute'>;

export interface EnqueueOptions {
  /** Not before this instant. */
  readonly startAfter?: Date;
}

interface RegisteredJob {
  readonly name: string;
  /** Set for jobs that run on a schedule. */
  readonly cron?: string;
  readonly run: (data: unknown) => Promise<void>;
}

/**
 * Background jobs on pg-boss, in our own Postgres (ADR 0019). Runs with `app_runtime`'s data
 * access only: migrations own the queue's schema (ADR 0025).
 */
@Injectable()
export class JobQueue
  implements OnApplicationBootstrap, BeforeApplicationShutdown, OnApplicationShutdown
{
  private readonly logger = new Logger(JobQueue.name);
  private readonly jobs = new Map<string, RegisteredJob>();
  private readonly boss: PgBoss;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.boss = new PgBoss({
      connectionString: config.database.url,
      schema: JOB_SCHEMA,
      max: config.jobs.maxConnections,
      migrate: false,
      createSchema: false,
      supervise: config.jobs.isWorkerEnabled,
      schedule: config.jobs.isWorkerEnabled,
    });
    this.boss.on('error', (error) => {
      this.logger.error({ event: 'jobs.queue_error', err: error }, 'Job queue error');
    });
    this.boss.on('warning', ({ message }) => {
      this.logger.warn({ event: 'jobs.queue_warning' }, message);
    });
  }

  /** Call from a module's `onModuleInit`: queues are created, and workers start, once all are known. */
  register<Payload extends JobPayload>(
    definition: JobDefinition<Payload>,
    handler: JobHandler<Payload>,
  ): void {
    if (this.jobs.has(definition.name)) {
      throw new Error(`Job ${definition.name} is already registered`);
    }
    this.jobs.set(definition.name, {
      name: definition.name,
      run: (data) => handler(definition.payloadSchema.parse(data)),
    });
  }

  /** A job that runs on a schedule, in Indian time, once per run however many instances there are. */
  registerScheduled(
    definition: JobDefinition<Record<string, never>>,
    cron: string,
    handler: () => Promise<void>,
  ): void {
    this.register(definition, handler);
    this.jobs.set(definition.name, { name: definition.name, cron, run: handler });
  }

  /** Pass the open transaction, so the job exists only if the change that caused it commits. */
  async enqueue<Payload extends JobPayload>(
    executor: JobExecutor,
    definition: JobDefinition<Payload>,
    payload: Payload,
    { startAfter }: EnqueueOptions = {},
  ): Promise<void> {
    await this.boss.send(definition.name, definition.payloadSchema.parse(payload), {
      db: fromDrizzle(executor, sql),
      ...(startAfter === undefined ? {} : { startAfter }),
    });
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.boss.start();
    for (const job of this.jobs.values()) {
      await this.prepareQueue(job.name);
      if (this.config.jobs.isWorkerEnabled) {
        await this.startWorker(job);
        if (job.cron !== undefined) {
          await this.boss.schedule(job.name, job.cron, {}, { tz: SCHEDULE_TIME_ZONE });
        }
      }
    }
  }

  /** Lets running jobs finish while the database and the other providers are still available. */
  async beforeApplicationShutdown(): Promise<void> {
    if (this.config.jobs.isWorkerEnabled) {
      await Promise.all([...this.jobs.keys()].map((name) => this.boss.offWork(name)));
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.boss.stop({ graceful: true, timeout: STOP_TIMEOUT_MS });
  }

  /** `createQueue` leaves an existing queue alone, so the policy is applied again afterwards. */
  private async prepareQueue(name: string): Promise<void> {
    const deadLetter = `${name}${DEAD_LETTER_SUFFIX}`;
    await this.boss.createQueue(deadLetter);
    await this.boss.createQueue(name, { ...RETRY_POLICY, deadLetter });
    await this.boss.updateQueue(name, { ...RETRY_POLICY, deadLetter });
  }

  private async startWorker(job: RegisteredJob): Promise<void> {
    await this.boss.work(
      job.name,
      { batchSize: 1, includeMetadata: true, pollingIntervalSeconds: POLLING_INTERVAL_SECONDS },
      async (batch: JobWithMetadata[]) => {
        for (const queued of batch) {
          await this.runJob(job, queued);
        }
      },
    );
  }

  /**
   * pg-boss stores whatever a worker throws in the database. The original error may carry personal
   * data, so it is only logged (safely) and a fixed message is thrown in its place.
   */
  private async runJob(job: RegisteredJob, queued: JobWithMetadata): Promise<void> {
    const hasSucceeded = await this.attempt(job, queued);
    if (!hasSucceeded) {
      throw new Error(`Job ${job.name} failed; see the logs for job ${queued.id}`);
    }
  }

  private async attempt(job: RegisteredJob, queued: JobWithMetadata): Promise<boolean> {
    try {
      await job.run(queued.data);
      return true;
    } catch (error) {
      const isFinalAttempt = queued.retryCount >= queued.retryLimit;
      this.logger.error(
        {
          event: isFinalAttempt ? 'jobs.dead_lettered' : 'jobs.attempt_failed',
          job: job.name,
          jobId: queued.id,
          attempt: queued.retryCount + 1,
          err: error,
        },
        'Background job failed',
      );
      return false;
    }
  }
}
