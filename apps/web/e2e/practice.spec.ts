import { randomUUID } from 'node:crypto';
import {
  arrangeConfirmedBooking,
  arrangePractice,
  arrangePractitioner,
  arrangeProfile,
  indianTime,
} from './support/arrange';
import {
  expectNoAccessibilityViolations,
  expectNoSidewaysScroll,
  signInAsNewMember,
  signInAsNewPractitioner,
} from './support/flows';
import { expect, test } from './support/test';

test('a practitioner sets up a practice and makes it visible', async ({ page }) => {
  await signInAsNewPractitioner(page, 'practice');

  await test.step('nothing else can be set up before the profile', async () => {
    await page.getByRole('link', { name: 'Practice' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome to your practice' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.goto('/practice/services');
    await expect(page.getByRole('heading', { name: 'Your public profile' })).toBeVisible();
  });

  await test.step('the profile explains what is wrong, and keeps what was typed', async () => {
    await page.getByLabel('Name', { exact: true }).fill('Meera Iyer');
    await page.getByLabel('Headline').fill('Guided meditation');
    await page.getByLabel('About you').fill('We begin with silence.\n<b>Then we talk.</b>');
    await page.getByLabel('Specialities').fill('Meditation, Vedanta');
    await page.getByLabel('Time zone').selectOption('Asia/Kolkata');
    await page.getByLabel('Meeting link').fill('https://evil.example/room');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText(/Enter a full link from Google Meet/)).toBeVisible();
    await expect(
      page.getByRole('group', { name: 'Session languages' }).getByText('This field is required.'),
    ).toBeVisible();
    await expect(page.getByLabel('Headline')).toHaveValue('Guided meditation');
    await expectNoAccessibilityViolations(page);

    await page.getByRole('checkbox', { name: 'Hindi' }).click();
    await page.getByLabel('Meeting link').fill('');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Your profile has been saved.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Make profile visible' })).toBeDisabled();
  });

  await test.step('a service', async () => {
    await page.getByRole('link', { name: 'Add a service clients can book' }).click();
    await page.getByRole('link', { name: 'Add a service', exact: true }).click();
    await page.getByLabel('Name of the service').fill('Quiet hour');
    await page.getByLabel('Price in rupees').fill('1,500');
    await page.getByRole('button', { name: 'Add service' }).click();
    await expect(page.getByText(/Enter an amount between/)).toBeVisible();
    await page.getByLabel('Price in rupees').fill('1500.50');
    await page.getByRole('button', { name: 'Add service' }).click();
    await expect(page.getByText('The service has been saved.')).toBeVisible();
    await expect(page.getByText('₹1,500.50 · 60 minutes')).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.getByRole('link', { name: 'Edit Quiet hour' }).click();
    await expect(page.getByLabel('Price in rupees')).toHaveValue('1500.50');
    await page.getByLabel('Length in minutes').fill('45');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('₹1,500.50 · 45 minutes')).toBeVisible();
  });

  await test.step('hours, on a phone', async () => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/practice/availability');
    await page.getByRole('button', { name: 'Add hours on Monday' }).click();
    await page.getByLabel('Monday, period 1: until').fill('09:00');
    await page.getByRole('button', { name: 'Save hours' }).click();
    await expect(page.getByText(/Each period must end after it starts/)).toBeVisible();
    await page.getByLabel('Monday, period 1: until').fill('18:00');
    await page.getByRole('button', { name: /Monday’s hours/ }).click();
    await page.getByRole('button', { name: 'Save hours' }).click();
    await expect(page.getByText('Your hours have been saved.')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await page.reload();
    await expect(page.getByLabel('Friday, period 1: until')).toHaveValue('18:00');
  });

  await test.step('time off', async () => {
    const day = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await page.getByLabel('From', { exact: true }).fill(`${day}T12:00`);
    await page.getByLabel('Until', { exact: true }).fill(`${day}T11:00`);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText(/The end must be after the start/)).toBeVisible();
    await page.getByLabel('Until', { exact: true }).fill(`${day}T17:00`);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    // Shown on the practitioner's own clock, exactly as typed.
    await expect(page.getByText(/12:00\s–\s5:00\s?pm/i)).toBeVisible();
    await page.getByRole('button', { name: /^Remove: Time off/ }).click();
    await expect(page.getByText('Nothing planned.')).toBeVisible();
  });

  await test.step('visible, then hidden again', async () => {
    await page.goto('/practice');
    await page.getByRole('link', { name: 'Add a meeting link to your profile' }).click();
    await page.getByLabel('Meeting link').fill('https://meet.google.com/abc-defg-hij');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await page.getByRole('button', { name: 'Make profile visible' }).click();
    await expect(page.getByText('Your profile is now visible to clients.')).toBeVisible();
    await expect(page.getByText('Visible to clients', { exact: true })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.goto('/practice/profile');
    await page.getByLabel('Meeting link').fill('');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText(/so it needs a meeting link/)).toBeVisible();
    await page.goto('/practice');
    await page.getByRole('button', { name: 'Hide profile' }).click();
    await expect(page.getByText('Your profile is now hidden.')).toBeVisible();
  });

  await test.step('a service that is not theirs does not exist', async () => {
    await page.goto(`/practice/services/${randomUUID()}`);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});

test('a practitioner sees who is coming, and can cancel with a full refund', async ({ page }) => {
  const { userId } = await signInAsNewPractitioner(page, 'sessions');
  const practice = await arrangePractice(userId, 'Meera Iyer');
  const other = await arrangePractitioner('Another Practitioner');
  await arrangeProfile(other.userId, 'Sam Rivers', 'Europe/London');
  const bookingId = await arrangeConfirmedBooking(other.userId, practice, indianTime(3, 10));

  await page.goto('/practice');
  await page.getByRole('link', { name: /^Bookings/ }).click();
  await expect(page.getByText('Quiet hour, with Sam Rivers')).toBeVisible();
  // On the practitioner's clock, not the client's.
  await expect(page.getByText(/10:00\s–\s11:00\s?am/)).toBeVisible();
  await expectNoAccessibilityViolations(page);
  await page.goto(`/practice/bookings/${bookingId}`);
  await expectNoAccessibilityViolations(page);
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByText(/Your client gets a full refund of ₹1,500/)).toBeVisible();
  await page.getByRole('button', { name: 'Yes, cancel it' }).click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();

  const elsewhere = await arrangeConfirmedBooking(userId, other, indianTime(3, 14));
  await page.goto(`/practice/bookings/${elsewhere}`);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('the practice is closed to everyone else', async ({ page }) => {
  await page.goto('/practice/services');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await signInAsNewMember(page, 'no-practice');
  const sections = page.getByRole('navigation', { name: 'Main' });
  await expect(sections.getByRole('link', { name: 'Practice', exact: true })).toHaveCount(0);
  for (const path of [
    '/practice',
    '/practice/profile',
    '/practice/availability',
    '/practice/bookings',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  }
});
