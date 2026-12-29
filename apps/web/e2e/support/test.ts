import { randomBytes } from 'node:crypto';
import { expect, test as base } from '@playwright/test';

/** Problems a person might not notice, but that must never ship. */
const FORBIDDEN_CONSOLE_TEXT = /MISSING_MESSAGE|INVALID_MESSAGE|FORMATTING_ERROR|hydrat/i;

function privateAddress(): string {
  return `10.${[...randomBytes(3)].join('.')}`;
}

/**
 * Playwright's `test`, which also fails when a page throws, renders differently on the server and
 * in the browser, or uses a translation that was not sent to it.
 */
export const test = base.extend<{ pageProblems: undefined }>({
  // Each test is a different visitor, so our own per-address limits stay on without tests using up
  // each other's allowance.
  // eslint-disable-next-line no-empty-pattern
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ 'X-Forwarded-For': privateAddress() });
  },
  pageProblems: [
    async ({ page }, provide) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => {
        if (FORBIDDEN_CONSOLE_TEXT.test(message.text())) {
          problems.push(message.text());
        }
      });
      await provide(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
