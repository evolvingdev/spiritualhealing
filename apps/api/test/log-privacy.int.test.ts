import type { Server } from 'node:http';
import { Controller, Get, Inject } from '@nestjs/common';
import type { Database } from '@spiritualhealing/db';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { Public } from '../src/auth/decorators.js';
import { DATABASE } from '../src/database/database.module.js';
import { expectErrorEnvelope } from './support/error-envelope.js';
import { createTestApp, type TestApp } from './support/test-app.js';
import { createTokenSigner } from './support/token-signer.js';

const PERSONAL_VALUE = 'asha.private@example.test';

/** Fails inside Postgres with a personal value as the query's parameter. */
@Controller('test-failing-query')
class FailingQueryController {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  @Get()
  @Public()
  async fail(): Promise<void> {
    await this.db.execute(sql`select ${PERSONAL_VALUE}::uuid`);
  }
}

describe('logging of failed database queries', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp({
      runtimeDatabaseUrl: inject('runtimeDatabaseUrl'),
      signer: await createTokenSigner(),
      extraControllers: [FailingQueryController],
    });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('logs what failed without the values that were in the query', async () => {
    const server: Server = testApp.app.getHttpServer();
    const response = await request(server).get('/api/v1/test-failing-query');

    expect(response.status).toBe(500);
    expectErrorEnvelope(response.body, 'internal_error');
    expect(testApp.logs()).toContain('Request failed');
    expect(testApp.logs()).toContain('DrizzleQueryError');
    expect(testApp.logs()).toContain('22P02');
    expect(testApp.logs()).not.toContain(PERSONAL_VALUE);
  });
});
