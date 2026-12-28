import { randomUUID } from 'node:crypto';
import { Controller, Inject, type OnModuleInit } from '@nestjs/common';
import type { Database } from '@spiritualhealing/db';
import postgres, { type Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { z } from 'zod';
import { DATABASE } from '../src/database/database.module.js';
import type { JobDefinition } from '../src/infrastructure/jobs/job-definition.js';
import { JobQueue } from '../src/infrastructure/jobs/job-queue.js';
import { createTestApp, type TestApp } from './support/test-app.js';
import { createTokenSigner } from './support/token-signer.js';

const PERSONAL_VALUE = 'asha.private@example.test';
const RETRY_LIMIT = 5;
const FAR_FUTURE = new Date('2100-01-01T00:00:00Z');
const WAIT = { timeout: 15_000, interval: 100 };

const testJob: JobDefinition<{ readonly recordId: string }> = {
  name: 'test.record-seen',
  payloadSchema: z.strictObject({ recordId: z.uuid() }),
};

const handled: string[] = [];
const failing = new Set<string>();

/** Stands in for a feature module: registers its job the way real modules do. */
@Controller()
class TestJobRegistrar implements OnModuleInit {
  constructor(@Inject(JobQueue) private readonly jobs: JobQueue) {}

  onModuleInit(): void {
    this.jobs.register(testJob, ({ recordId }) => {
      handled.push(recordId);
      return failing.has(recordId)
        ? Promise.reject(new SyntaxError(`Unexpected token in ${PERSONAL_VALUE}`))
        : Promise.resolve();
    });
  }
}

interface JobRow {
  readonly state: string;
  readonly output: unknown;
}

describe('background jobs', () => {
  let testApp: TestApp;
  let jobs: JobQueue;
  let db: Database;
  let fixtures: Sql;

  const jobFor = async (queue: string, recordId: string): Promise<JobRow | undefined> => {
    const rows = await fixtures<JobRow[]>`
      select state::text, output from pgboss.job
      where name = ${queue} and data ->> 'recordId' = ${recordId}
    `;
    return rows[0];
  };

  beforeAll(async () => {
    fixtures = postgres(inject('fixturesDatabaseUrl'), { max: 1, onnotice: () => undefined });
    testApp = await createTestApp({
      runtimeDatabaseUrl: inject('runtimeDatabaseUrl'),
      signer: await createTokenSigner(),
      extraControllers: [TestJobRegistrar],
      isJobWorkerEnabled: true,
    });
    jobs = testApp.app.get(JobQueue);
    db = testApp.app.get<Database>(DATABASE);
  });

  afterAll(async () => {
    await testApp.close();
    await fixtures.end();
  });

  it('runs a job queued in a transaction that commits', async () => {
    const recordId = randomUUID();
    await db.transaction((tx) => jobs.enqueue(tx, testJob, { recordId }));
    await vi.waitFor(async () => {
      expect((await jobFor(testJob.name, recordId))?.state).toBe('completed');
    }, WAIT);
    expect(handled.filter((id) => id === recordId)).toHaveLength(1);
  });

  it('queues nothing when the transaction rolls back', async () => {
    const recordId = randomUUID();
    const rolledBack = db.transaction(async (tx) => {
      await jobs.enqueue(tx, testJob, { recordId });
      throw new Error('the booking could not be saved');
    });
    await expect(rolledBack).rejects.toThrow('the booking could not be saved');
    expect(await jobFor(testJob.name, recordId)).toBeUndefined();
  });

  it('holds a delayed job back', async () => {
    const recordId = randomUUID();
    await jobs.enqueue(db, testJob, { recordId }, { startAfter: FAR_FUTURE });
    expect((await jobFor(testJob.name, recordId))?.state).toBe('created');
  });

  it('refuses a payload that is not IDs only', async () => {
    await expect(jobs.enqueue(db, testJob, { recordId: PERSONAL_VALUE })).rejects.toThrow();
  });

  it('retries a failure without storing or logging what the error said', async () => {
    const recordId = randomUUID();
    failing.add(recordId);
    await jobs.enqueue(db, testJob, { recordId });
    await vi.waitFor(async () => {
      expect((await jobFor(testJob.name, recordId))?.state).toBe('retry');
    }, WAIT);

    const stored = JSON.stringify((await jobFor(testJob.name, recordId))?.output);
    expect(stored).toContain('see the logs for job');
    expect(stored).not.toContain(PERSONAL_VALUE);
    expect(testApp.logs()).toContain('jobs.attempt_failed');
    expect(testApp.logs()).not.toContain(PERSONAL_VALUE);
  });

  it('moves a job to the dead letters after its last attempt', async () => {
    const recordId = randomUUID();
    failing.add(recordId);
    await jobs.enqueue(db, testJob, { recordId }, { startAfter: FAR_FUTURE });
    // As if every earlier attempt had failed; the real back-off would take over an hour.
    await fixtures`
      update pgboss.job set retry_count = ${RETRY_LIMIT}, start_after = now()
      where name = ${testJob.name} and data ->> 'recordId' = ${recordId}
    `;
    await vi.waitFor(async () => {
      expect(await jobFor(`${testJob.name}.dead`, recordId)).toBeDefined();
    }, WAIT);
    expect((await jobFor(testJob.name, recordId))?.state).toBe('failed');
    expect(testApp.logs()).toContain('jobs.dead_lettered');
  });

  it('cannot change the queue’s schema with the API’s own role', async () => {
    const runtime = postgres(inject('runtimeDatabaseUrl'), { max: 1 });
    try {
      await expect(runtime`create table pgboss.intruder (id int)`).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await runtime.end();
    }
  });
});
