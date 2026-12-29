import { defineConfig } from '@playwright/test';

/** Other ports let the suite run while something else is using the usual ones. */
const WEB_PORT = process.env.E2E_WEB_PORT ?? '3000';
const API_PORT = process.env.E2E_API_PORT ?? '3001';
const WEB_URL = `http://localhost:${WEB_PORT}`;
const API_URL = `http://127.0.0.1:${API_PORT}`;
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
  // Both servers read their own `.env`; what is set here wins over it.
  webServer: [
    {
      command: 'node --env-file=.env dist/main.js',
      cwd: '../api',
      env: {
        PORT: API_PORT,
        WEB_BASE_URL: WEB_URL,
        // No test may reach a real payment provider, whatever keys the developer has set up.
        RAZORPAY_KEY_ID: '',
        RAZORPAY_KEY_SECRET: '',
        RAZORPAY_WEBHOOK_SECRET: '',
        PLATFORM_COMMISSION_PERCENT: '',
      },
      url: `${API_URL}/api/health/ready`,
      reuseExistingServer: true,
      timeout: SERVER_START_TIMEOUT_MS,
    },
    {
      // The dev server: a production build refuses plain-http URLs, as it should.
      command: `pnpm exec next dev --port ${WEB_PORT}`,
      env: { SITE_URL: WEB_URL, API_INTERNAL_URL: API_URL },
      url: WEB_URL,
      reuseExistingServer: true,
      timeout: SERVER_START_TIMEOUT_MS,
    },
  ],
});
