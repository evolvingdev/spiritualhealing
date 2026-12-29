import { defineConfig } from '@playwright/test';

const WEB_URL = 'http://localhost:3000';
const API_READY_URL = 'http://127.0.0.1:3001/api/health/ready';
const SERVER_START_TIMEOUT_MS = 180_000;

/**
 * End-to-end tests against the real local stack: Supabase (`pnpm supabase:start`, then
 * `pnpm db:setup:local`), the built API and the web app. Emails are read from Mailpit.
 * Files run two at a time, tests within a file in order. All of them share one Supabase, which sees
 * every sign-in as coming from the web server and allows 30 in 5 minutes: sign in once per file
 * where a test is not about signing in.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: WEB_URL,
    // The installed Chrome, so the suite needs no separate browser download.
    channel: 'chrome',
    locale: 'en-IN',
    trace: 'retain-on-failure',
    // A control that never appears should fail quickly, not use up the whole test.
    actionTimeout: 15_000,
  },
  webServer: [
    {
      command: 'node --env-file=.env dist/main.js',
      cwd: '../api',
      url: API_READY_URL,
      reuseExistingServer: true,
      timeout: SERVER_START_TIMEOUT_MS,
    },
    {
      // The dev server: a production build refuses plain-http URLs, as it should.
      command: 'pnpm exec next dev --port 3000',
      url: WEB_URL,
      reuseExistingServer: true,
      timeout: SERVER_START_TIMEOUT_MS,
    },
  ],
});
