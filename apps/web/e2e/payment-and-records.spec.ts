import {
  arrangeConfirmedBooking,
  arrangePayment,
  arrangePractice,
  arrangePractitioner,
  arrangeProfile,
  confirmHeldBooking,
  countRecordViews,
  indianTime,
} from './support/arrange';
import {
  completeOnboarding,
  expectAnnounced,
  expectNoAccessibilityViolations,
  expectNoSidewaysScroll,
  signInAsNewMember,
  signInAsNewPractitioner,
  signInWithPassword,
  signOut,
} from './support/flows';
import { createConfirmedUser, uniqueEmail, uniquePassword } from './support/local-stack';
import { expect, test } from './support/test';

const INDIA = 'Asia/Kolkata';

/**
 * Paying itself needs a Razorpay account. Here the API has none, on purpose: these tests cover
 * everything around it, and `checkout.test.tsx` covers the checkout with a stand-in.
 */
test('only the payment page lets Razorpay in', async ({ page, request }) => {
  await page.route('https://checkout.razorpay.com/**', (route) => route.abort());
  const practitioner = await arrangePractitioner('Kavya Nair');
  const email = uniqueEmail('payer');
  const password = uniquePassword();
  const userId = await createConfirmedUser(email, password);
  await signInWithPassword(page, email, password);
  await completeOnboarding(page);
  await arrangeProfile(userId, 'Sam Rivers', INDIA);
  const start = indianTime(5, 12).toISOString();
  await page.goto(
    `/practitioners/${practitioner.slug}/book/${practitioner.serviceId}?start=${start}`,
  );
  await page.getByRole('button', { name: 'Hold this time' }).click();

  await expect(page.getByRole('heading', { name: 'Pay for your session' })).toBeVisible();
  await expect(page.getByRole('timer')).toBeVisible();
  await expectNoAccessibilityViolations(page);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  const payPath = new URL(page.url()).pathname;
  const bookingPath = payPath.replace(/\/pay$/, '');

  const headersOf = async (path: string) => (await page.request.get(path)).headers();
  const payment = await headersOf(payPath);
  expect(payment['content-security-policy']).toContain('frame-src https://api.razorpay.com;');
  expect(payment['content-security-policy']).not.toContain("script-src 'unsafe-inline'");
  expect(payment['permissions-policy']).toContain('payment=(self "https://api.razorpay.com")');
  expect(payment['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
  expect(payment['x-frame-options']).toBe('DENY');
  for (const path of [bookingPath, '/bookings', '/', '/account']) {
    const other = await headersOf(path);
    expect(other['content-security-policy'], path).toContain("frame-src 'none';");
    expect(other['permissions-policy'], path).toContain('payment=()');
    expect(other['cross-origin-opener-policy'], path).toBe('same-origin');
  }
  // Asked without this tab's cookies, which would remember the language.
  const hindi = await request.get(`/hi-IN${payPath}`, { maxRedirects: 0 });
  expect(hindi.headers()['content-security-policy']).toContain(
    'frame-src https://api.razorpay.com;',
  );

  await page.getByRole('button', { name: 'Pay ₹1,500' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('temporarily unavailable');
  await page.getByRole('link', { name: 'Not now, back to the booking' }).click();
  await expect(page.getByText('We are holding this time for you')).toBeVisible();
  // Leaving was a full page load, so the wider policy is gone from this tab.
  expect(await page.evaluate(() => performance.getEntriesByType('navigation').length)).toBe(1);
  await expect(page.getByRole('link', { name: 'Pay ₹1,500' })).toHaveAttribute('href', payPath);

  await test.step('signing in on the way there still loads the page with its own policy', async () => {
    await signOut(page);
    await page.goto(payPath);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Pay for your session' })).toBeVisible();
    await page.waitForFunction(
      (path) =>
        performance
          .getEntriesByType('navigation')
          .some(({ name }) => new URL(name).pathname === path),
      payPath,
    );
  });

  await test.step('a page from before the payment cannot cancel the paid booking', async () => {
    await page.goto(bookingPath);
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText(/You have not paid yet/)).toBeVisible();
    await confirmHeldBooking(bookingPath.split('/').at(-1) ?? '');
    await page.getByRole('button', { name: 'Yes, cancel it' }).click();
    await expect(page.getByText(/This booking has just changed/)).toBeVisible();
    await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText(/You will get ₹1,500 back/)).toBeVisible();
  });
});

test('a client shares something beforehand, and only their practitioner reads it', async ({
  page,
  browser,
}) => {
  const secret = 'I have been grieving <b>since March</b>.';
  const { userId: clientId } = await signInAsNewMember(page, 'sharer');
  await arrangeProfile(clientId, 'Sam Rivers', INDIA);
  const practice = await (await browser.newContext()).newPage();
  const { userId: practitionerId } = await signInAsNewPractitioner(practice, 'reader');
  const practitioner = await arrangePractice(practitionerId, 'Meera Iyer');
  const bookingId = await arrangeConfirmedBooking(clientId, practitioner, indianTime(2, 10));
  await arrangePayment(bookingId, practitioner);

  await test.step('the receipt', async () => {
    await page.goto(`/bookings/${bookingId}`);
    await page.getByRole('link', { name: /^Receipt/ }).click();
    await expect(page.getByText(/^SPR-\d{6}$/)).toBeVisible();
    await expect(page.getByText('₹1,500', { exact: true })).toBeVisible();
    await expect(page.getByText(/not a tax invoice/)).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  await test.step('no notes about a client who has not agreed', async () => {
    await practice.goto(`/practice/bookings/${bookingId}/records`);
    await expect(practice.getByText('Your client has not shared anything.')).toBeVisible();
    await practice.getByLabel('Notes about this session').fill('Spoke softly.');
    await practice.getByRole('button', { name: 'Save' }).click();
    await expect(practice.getByText(/has not agreed to notes being kept/)).toBeVisible();
    await expect(practice.getByLabel('Notes about this session')).toHaveValue('Spoke softly.');
  });

  await test.step('consent comes first, unticked', async () => {
    await page.goto(`/bookings/${bookingId}/intake`);
    await expect(page.getByRole('heading', { name: 'First, your consent' })).toBeVisible();
    await expect(page.getByRole('checkbox')).not.toBeChecked();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Agree and continue' }).click();
    await expect(page.getByText('Please confirm this to continue.')).toBeVisible();
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Agree and continue' }).click();
    await expectAnnounced(page, 'Thank you. You can begin.');
  });

  await test.step('then the client writes, on a phone', async () => {
    await page.setViewportSize({ width: 320, height: 640 });
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await page.getByLabel('What would you like your practitioner to know?').fill(secret);
    await page.getByRole('button', { name: 'Save' }).click();
    await expectAnnounced(page, 'Saved. Your practitioner can read what you wrote.');
    expect(page.url()).not.toContain('grieving');
    expect(await page.title()).not.toContain('grieving');
    // The browser's Back button shows the new text, never the page as it was before saving.
    await page.goBack();
    await expect(page.getByLabel('What would you like your practitioner to know?')).toHaveValue(
      secret,
    );
  });

  await test.step('each opening is recorded, and nothing else is', async () => {
    const before = await countRecordViews(practitionerId);
    await practice.goto(`/practice/bookings/${bookingId}`);
    const records = practice.getByRole('link', { name: /Client’s answers and your notes/ });
    await records.hover();
    await expect(practice.getByText('Sam Rivers')).toBeVisible();
    expect(await countRecordViews(practitionerId)).toBe(before);
    await records.click();
    // Shown as it was typed, never as markup.
    await expect(practice.getByText(secret)).toBeVisible();
    await expectNoAccessibilityViolations(practice);
    expect(await countRecordViews(practitionerId)).toBe(before + 2);

    await practice.getByLabel('Notes about this session').fill('Begin gently next time.');
    await practice.getByRole('button', { name: 'Save' }).click();
    await expect(practice.getByText('Your notes have been saved.')).toBeVisible();
    // Saving does not open the records once more.
    expect(await countRecordViews(practitionerId)).toBe(before + 2);
  });

  await test.step('the practitioner’s earnings', async () => {
    await practice.goto('/practice/earnings');
    await expect(practice.getByText('₹1,275')).toHaveCount(3);
    await expectNoAccessibilityViolations(practice);
  });

  await test.step('nobody else’s records can be opened', async () => {
    const other = await arrangePractitioner('Another Practitioner');
    const theirs = await arrangeConfirmedBooking(practitionerId, other, indianTime(3, 10));
    for (const path of ['intake', 'receipt']) {
      await page.goto(`/bookings/${theirs}/${path}`);
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    }
    await practice.goto(`/practice/bookings/${theirs}/records`);
    await expect(practice.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
