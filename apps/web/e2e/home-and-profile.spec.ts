import {
  expectNoAccessibilityViolations,
  expectNoSidewaysScroll,
  signInAsNewMember,
} from './support/flows';
import { expect, test } from './support/test';

const PHONE = { width: 320, height: 640 };

test.describe('the public home page', () => {
  test('explains the service, and leads to an account', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: 'A calm space for your spiritual wellbeing' }),
    ).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.getByText('What do I need for a session?').click();
    await expect(page.getByText(/A phone or computer with a camera/)).toBeVisible();
    await page.getByRole('link', { name: 'Create an account' }).click();
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  });

  test('fits a small phone in both languages', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/');
    await expectNoSidewaysScroll(page);
    await page.getByRole('link', { name: 'हिन्दी' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN');
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
  });

  test('may be listed by search engines, while private pages may not', async ({ page }) => {
    const robots = page.locator('meta[name="robots"]');
    await page.goto('/');
    await expect(robots).toHaveAttribute('content', 'index, follow');
    await expect(page.locator('link[rel="alternate"][hreflang="hi-IN"]')).toHaveCount(1);
    await page.goto('/sign-in');
    await expect(robots).toHaveAttribute('content', 'noindex, nofollow');

    const sitemap = await (await page.request.get('/sitemap.xml')).text();
    expect(sitemap).toContain('/hi-IN/legal/privacy');
    expect(sitemap).not.toContain('/account');
    expect(await (await page.request.get('/robots.txt')).text()).toContain('/sitemap.xml');
  });
});

test.describe('personal details', () => {
  test('suggests the device’s time zone, and keeps what is saved', async ({ page }) => {
    await signInAsNewMember(page, 'profile');
    await page.goto('/account');
    await page.getByRole('link', { name: /Your details/ }).click();
    await expect(page.getByRole('heading', { name: 'Your details' })).toBeVisible();
    await expect(page.getByLabel('Time zone')).not.toHaveValue('');
    await expectNoAccessibilityViolations(page);

    await page.getByLabel('Time zone').selectOption('Europe/London');
    await page.getByLabel('Name').fill('<script>');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(/something that cannot be used here/)).toBeVisible();
    await expect(page.getByLabel('Time zone')).toHaveValue('Europe/London');

    await page.getByLabel('Name').fill('Asha Rao');
    await page.getByLabel('Language for our emails').selectOption('hi-IN');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Your details have been saved.')).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Name')).toHaveValue('Asha Rao');
    await expect(page.getByLabel('Time zone')).toHaveValue('Europe/London');
    await expect(page.getByLabel('Language for our emails')).toHaveValue('hi-IN');
  });

  test('keeps the sections within reach on a phone', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await signInAsNewMember(page, 'phone');
    await page.goto('/account/profile');
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    const account = page.getByRole('navigation', { name: 'Main' }).getByRole('link', {
      name: 'Account',
    });
    await expect(account).toHaveAttribute('aria-current', 'page');
    await account.click();
    await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
  });
});
