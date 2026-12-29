import { readFile } from 'node:fs/promises';
import {
  arrangeConfirmedBooking,
  arrangePayment,
  arrangePractitioner,
  arrangeProfile,
  indianTime,
} from './support/arrange';
import {
  completeOnboarding,
  expectNoAccessibilityViolations,
  expectNoSidewaysScroll,
  signInAsNewAdmin,
  signInAsNewMember,
  signInWithPassword,
} from './support/flows';
import { createConfirmedUser, uniqueEmail, uniquePassword } from './support/local-stack';
import { expect, test } from './support/test';

const PHONE = { width: 320, height: 640 };

/** The list goes by ID and other tests leave entries in it: begin just before this one. */
function justBefore(id: string): string {
  const last = Number.parseInt(id.slice(-8), 16);
  return id.slice(0, -8) + (last - 1).toString(16).padStart(8, '0');
}

test('an admin suspends a practice, cancels a booking and records a transfer', async ({ page }) => {
  const practitioner = await arrangePractitioner('Meera Iyer');
  const client = await arrangePractitioner('Sam Rivers');
  const bookingId = await arrangeConfirmedBooking(client.userId, practitioner, indianTime(3, 10));
  await arrangePayment(bookingId, practitioner);
  await signInAsNewAdmin(page, 'administrator');

  await test.step('begin in administration', async () => {
    await expect(page.getByRole('heading', { name: 'Administration' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('link', { name: /^Practitioner access/ }).click();
  });

  await test.step('suspend, then reinstate', async () => {
    const publicPage = `/practitioners/${practitioner.slug}`;
    await page.getByLabel('Email address').fill(practitioner.email);
    await page.getByRole('button', { name: 'Look up' }).click();
    await expect(page.getByText(/also cancels their upcoming sessions/)).toBeVisible();
    await page.getByRole('button', { name: 'Suspend profile' }).click();
    await expect(page.getByText(/The profile is now suspended/)).toBeVisible();
    await expectNoAccessibilityViolations(page);
    expect((await page.request.get(publicPage)).status()).toBe(404);
    await page.getByRole('button', { name: 'Reinstate profile' }).click();
    await expect(page.getByText('The profile has been reinstated.')).toBeVisible();
    expect((await page.request.get(publicPage)).status()).toBe(200);
  });

  await test.step('find and cancel their booking, without seeing names', async () => {
    await page.getByRole('link', { name: 'Their sessions as a practitioner' }).click();
    await expect(page.getByText('Showing one member’s bookings.')).toBeVisible();
    await expect(page.getByText(bookingId)).toBeVisible();
    await expect(page.getByText('Sam Rivers')).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText(/a full refund of ₹1,500, whatever the time/)).toBeVisible();
    await page.getByRole('button', { name: 'Yes, cancel it' }).click();
    await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  });

  await test.step('record a transfer, on a phone', async () => {
    await page.setViewportSize(PHONE);
    await page.goto(`/admin/payouts?cursor=${justBefore(practitioner.userId)}`);
    const card = page.getByRole('article').filter({ hasText: practitioner.userId });
    await expect(card.getByText('₹1,275')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await card.getByLabel(/Amount transferred/).fill('2000');
    await card.getByLabel('Bank reference').fill('??');
    await card.getByRole('button', { name: 'Record transfer' }).click();
    await expect(card.getByText(/Use 4 to 40 letters/)).toBeVisible();
    await card.getByLabel('Bank reference').fill(`UTR-${practitioner.userId.slice(0, 13)}`);
    await card.getByRole('button', { name: 'Record transfer' }).click();
    await expect(card.getByText('That is more than the practitioner is owed.')).toBeVisible();
    await card.getByLabel(/Amount transferred/).fill('1275');
    await card.getByRole('button', { name: 'Record transfer' }).click();
    await expect(page.getByText('The transfer has been recorded.')).toBeVisible();
    await page.goto(`/admin/payouts?cursor=${justBefore(practitioner.userId)}`);
    await expect(page.getByText(practitioner.userId)).toHaveCount(0);
  });
});

test('administration is closed to everyone else', async ({ page }) => {
  await signInAsNewMember(page, 'not-admin');
  for (const path of ['/admin', '/admin/bookings', '/admin/payouts']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  }
});

test('a member downloads their data, withdraws consent and leaves', async ({ page }) => {
  const words = 'A quiet morning — शांत सुबह.';
  const email = uniqueEmail('leaver');
  const password = uniquePassword();
  const userId = await createConfirmedUser(email, password);
  await signInWithPassword(page, email, password);
  await completeOnboarding(page);
  await arrangeProfile(userId, 'Asha Rao', 'Asia/Kolkata');

  await test.step('write something', async () => {
    await page.goto('/tracking');
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Agree and continue' }).click();
    await page.getByRole('link', { name: /^Journal/ }).click();
    await page.getByRole('link', { name: 'Write an entry' }).click();
    await page.getByLabel('Your words').fill(words);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Your entry has been saved.')).toBeVisible();
  });

  await test.step('download everything', async () => {
    await page.goto('/account');
    await page.getByRole('link', { name: /^Your data/ }).click();
    await expect(page.getByText('You have not been asked yet.', { exact: false })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download my data' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^spiriteal-data-\d{4}-\d{2}-\d{2}\.json$/);
    const file = JSON.parse(await readFile(await download.path(), 'utf8')) as Record<
      string,
      unknown[]
    >;
    expect(JSON.stringify(file.journal)).toContain(words);
    expect(JSON.stringify(file.account)).toContain(email);
    expect(JSON.stringify(file.account)).toContain('Asha Rao');
    expect(file.bookings).toEqual([]);
  });

  await test.step('withdraw consent, which deletes the journal', async () => {
    await page.setViewportSize(PHONE);
    await page.getByRole('button', { name: /^Withdraw: Journal/ }).click();
    await expect(page.getByText(/Your whole journal/)).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Withdraw and delete' }).click();
    await expect(page.getByText(/Your last decision was on/)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.goto('/tracking');
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Agree and continue' }).click();
    await page.getByRole('link', { name: /^Journal/ }).click();
    await expect(page.getByText('Your journal is empty')).toBeVisible();
  });

  const openDeletion = async () => {
    await page.goto('/account/privacy');
    await page.getByRole('button', { name: 'Delete my account', exact: true }).click();
  };
  const confirmDeletion = page.getByRole('button', { name: 'Delete my account for good' });

  await test.step('not while a booking is open', async () => {
    const practitioner = await arrangePractitioner('Meera Iyer');
    const bookingId = await arrangeConfirmedBooking(userId, practitioner, indianTime(4, 10));
    await openDeletion();
    await confirmDeletion.click();
    await expect(page.getByText('Please confirm this to continue.')).toBeVisible();
    await page.getByRole('checkbox').click();
    await confirmDeletion.click();
    await expect(page.getByText(/Your account still has something open/)).toBeVisible();
    await page.goto(`/bookings/${bookingId}`);
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await page.getByRole('button', { name: 'Yes, cancel it' }).click();
    await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  });

  await test.step('gone for good', async () => {
    await openDeletion();
    await page.getByRole('checkbox').click();
    await confirmDeletion.click();
    await expect(page.getByText(/Your account and your data have been deleted/)).toBeVisible();
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await signInWithPassword(page, email, password);
    await expect(page.getByText(/The email or password is incorrect/)).toBeVisible();
  });
});
