import { randomUUID } from 'node:crypto';
import {
  arrangeConfirmedBooking,
  arrangePractitioner,
  arrangeProfile,
  countBookings,
  indianTime,
} from './support/arrange';
import {
  completeOnboarding,
  expectAnnounced,
  expectNoAccessibilityViolations,
  expectNoSidewaysScroll,
  signInAsNewMember,
} from './support/flows';
import { readLinkPath, uniqueEmail, uniquePassword, waitForEmail } from './support/local-stack';
import { expect, test } from './support/test';

const LONDON = 'Europe/London';
const INDIA = 'Asia/Kolkata';

function show(at: Date, timeZone: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-IN', { ...options, timeZone }).format(at);
}

/** The day's label in the picker, such as "Tue 5 Jan". */
function dayLabel(at: Date, timeZone: string): RegExp {
  return new RegExp(`\\b${show(at, timeZone, { day: 'numeric', month: 'short' })}$`);
}

test.describe('from another country', () => {
  test.use({ timezoneId: LONDON });

  test('a visitor chooses a time, creates an account and holds that very time', async ({
    page,
  }) => {
    await page.route('https://checkout.razorpay.com/**', (route) => route.abort());
    const practitioner = await arrangePractitioner('Kavya Nair');
    const start = indianTime(5, 15);
    const londonTime = show(start, LONDON, { timeStyle: 'short' });

    await test.step('read the profile', async () => {
      await page.goto(`/practitioners/${practitioner.slug}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Kavya Nair' })).toBeVisible();
      await expect(page.getByText('₹1,500 · 60 minutes')).toBeVisible();
      expect(await page.content()).not.toContain('meet.google.com');
      await expectNoAccessibilityViolations(page);
      await page.getByRole('link', { name: 'Choose a time for Quiet hour' }).click();
    });

    await test.step('choose a day and time on their own clock', async () => {
      await expect(
        page.getByText(/shown in (Greenwich Mean Time|British Summer Time|London)/),
      ).toBeVisible();
      await expectNoAccessibilityViolations(page);
      await page.getByText(dayLabel(start, LONDON)).click();
      await page.getByRole('link', { name: londonTime, exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Check your booking' })).toBeVisible();
      await expect(page.getByText(/Full refund if you cancel by/)).toBeVisible();
      await expectNoAccessibilityViolations(page);
    });

    await test.step('create an account, and come back to the same time', async () => {
      const email = uniqueEmail('booker');
      await page.getByRole('link', { name: 'Create an account' }).click();
      await page.getByLabel('Email address').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(uniquePassword());
      const sentAfter = new Date(Date.now() - 1_000);
      await page.getByRole('button', { name: 'Create account' }).click();
      await expect(page.getByText(/Check your inbox/)).toBeVisible();
      await page.goto(readLinkPath((await waitForEmail(email, sentAfter)).html));
      await completeOnboarding(page);
      await expect(page.getByRole('heading', { name: 'Check your booking' })).toBeVisible();
    });

    await test.step('add a name first, since the practitioner needs one', async () => {
      await page.getByRole('button', { name: 'Hold this time' }).click();
      await expect(page.getByText(/Please add these first/)).toBeVisible();
      await page.getByLabel('Name').fill('Sam Rivers');
      await expect(page.getByLabel('Time zone')).toHaveValue(LONDON);
      await page.getByRole('button', { name: 'Save and continue' }).click();
    });

    await test.step('hold the time once, even with a double click', async () => {
      await page.getByRole('button', { name: 'Hold this time' }).dblclick();
      await expect(page.getByRole('heading', { name: 'Pay for your session' })).toBeVisible();
      await expect(page.getByText(show(start, LONDON, { dateStyle: 'full' }))).toBeVisible();
      await expect(page.getByText(/^(Greenwich Mean|British Summer) Time$/)).toBeVisible();
      await expect(page.getByRole('timer')).toHaveText(/^1[34]:\d\d left$/);
      await page.getByRole('link', { name: 'Not now, back to the booking' }).click();
      await expect(page.getByText('We are holding this time for you')).toBeVisible();
      await expect(page.getByText('Waiting for payment')).toBeVisible();
      await expectNoAccessibilityViolations(page);
      await page.getByRole('link', { name: 'All bookings' }).click();
      await expect(page.getByText('Quiet hour, with Kavya Nair')).toHaveCount(1);
    });
  });
});

test('someone who comes second is told so, and sees fresh times', async ({ page }) => {
  const [practitioner, other] = await Promise.all([
    arrangePractitioner('Ravi Menon'),
    arrangePractitioner('Another Client'),
  ]);
  const { userId } = await signInAsNewMember(page, 'second');
  await arrangeProfile(userId, 'Anil Kumar', INDIA);
  const start = indianTime(4, 11);
  const bookPath = `/practitioners/${practitioner.slug}/book/${practitioner.serviceId}`;
  await page.goto(`${bookPath}?start=${start.toISOString()}`);
  await expect(page.getByRole('button', { name: 'Hold this time' })).toBeVisible();

  await arrangeConfirmedBooking(other.userId, practitioner, start);
  await page.getByRole('button', { name: 'Hold this time' }).click();
  await expect(page.getByText(/That time is no longer free/)).toBeVisible();
  await page.getByText(dayLabel(start, INDIA)).click();
  await expect(page.getByRole('link', { name: /^10:00\sam$/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /^11:00\sam$/ })).toHaveCount(0);
  expect(await countBookings(userId)).toBe(0);

  // Made-up addresses lead back to the free times, or nowhere.
  await page.goto(`${bookPath}?start=yesterday`);
  await expect(page.getByText(/That time is no longer free/)).toBeVisible();
  await page.goto(`/practitioners/${practitioner.slug}/book/${randomUUID()}`);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('a client moves and cancels a booking, and cannot see anyone else’s', async ({ page }) => {
  const practitioner = await arrangePractitioner('Leela Das');
  const { userId } = await signInAsNewMember(page, 'manager');
  await arrangeProfile(userId, 'Anil Kumar', INDIA);
  const bookingId = await arrangeConfirmedBooking(userId, practitioner, indianTime(6, 10));

  await test.step('it is the next session on the home page', async () => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Welcome, Anil Kumar' })).toBeVisible();
    await expect(page.getByText('Quiet hour, with Leela Das')).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.goto(`/bookings/${bookingId}`);
    const join = page.getByRole('link', { name: 'Join the session' });
    await expect(join).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
    await expect(join).toHaveAttribute('rel', 'noopener noreferrer');
  });

  await test.step('move it, once', async () => {
    await page.getByRole('link', { name: 'Move to another time' }).click();
    const newStart = indianTime(7, 14);
    await page.getByText(dayLabel(newStart, INDIA)).click();
    await page.getByRole('link', { name: /^2:00\spm$/ }).click();
    await expect(page.getByRole('heading', { name: 'Move to this time?' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Move my booking' }).click();
    await expect(page.getByText('Your booking has been moved.')).toBeVisible();
    await expect(page.getByText(show(newStart, INDIA, { dateStyle: 'full' }))).toBeVisible();
    await expect(page.getByRole('link', { name: 'Move to another time' })).toHaveCount(0);
    await page.goto(`/bookings/${bookingId}/reschedule`);
    await expect(page.getByText('This booking cannot be moved')).toBeVisible();
  });

  await test.step('think twice about cancelling, then do it', async () => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/bookings/${bookingId}`);
    await expectNoSidewaysScroll(page);
    const open = page.getByRole('button', { name: 'Cancel booking' });
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Cancel this booking?' });
    await expect(dialog.getByText(/You will get ₹1,500 back/)).toBeVisible();
    // Pressing Enter once more must not cancel anything.
    await expect(dialog.getByRole('button', { name: 'Keep the booking' })).toBeFocused();
    await expectNoAccessibilityViolations(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await dialog.getByRole('button', { name: 'Yes, cancel it' }).click();
    await expectAnnounced(page, 'The booking has been cancelled.');
    await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
    await expect(page.getByText('₹1,500, to the account or card you paid with')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Join the session' })).toHaveCount(0);
  });

  await test.step('someone else’s booking does not exist', async () => {
    const other = await arrangePractitioner('Another Client');
    const theirs = await arrangeConfirmedBooking(other.userId, practitioner, indianTime(8, 10));
    for (const path of [`/bookings/${theirs}`, `/bookings/${theirs}/reschedule`, '/bookings/1']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    }
  });

  await test.step('too late for a refund, the client is told before cancelling', async () => {
    const quarterHour = 15 * 60 * 1000;
    const soon = Math.ceil(Date.now() / quarterHour) * quarterHour + 3 * 60 * 60 * 1000;
    const late = await arrangeConfirmedBooking(userId, practitioner, new Date(soon));
    await page.goto(`/bookings/${late}`);
    await expect(page.getByText('The time for a refund has passed.')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText(/you will not get any money back/)).toBeVisible();
  });
});
