import type { Server } from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { z } from 'zod';
import { createTestApp, type TestApp } from './support/test-app.js';
import { createTokenSigner } from './support/token-signer.js';

const documentSchema = z.object({
  paths: z.record(
    z.string(),
    z.record(
      z.string(),
      z.object({ summary: z.string().optional(), responses: z.record(z.string(), z.unknown()) }),
    ),
  ),
});

describe('the OpenAPI document', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp({
      runtimeDatabaseUrl: inject('runtimeDatabaseUrl'),
      signer: await createTokenSigner(),
    });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('describes every route, including its errors', async () => {
    const server: Server = testApp.app.getHttpServer();
    const response = await request(server).get('/api/openapi.json');
    expect(response.status).toBe(200);

    const { paths } = documentSchema.parse(response.body);
    expect(Object.keys(paths)).toContain('/api/v1/me/profile');
    const undocumented = Object.entries(paths).flatMap(([path, operations]) =>
      Object.entries(operations)
        .filter(([, { summary, responses }]) => !summary || !('default' in responses))
        .map(([method]) => `${method} ${path}`),
    );
    expect(undocumented).toEqual([]);
  });
});
