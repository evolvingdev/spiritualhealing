import { arrangeProfile } from './support/arrange';
import {
  expectAnnounced,
  expectNoAccessibilityViolations,
  expectNoSidewaysScroll,
  signInAsNewMember,
} from './support/flows';
import { expect, test } from './support/test';

const PHONE = { width: 320, height: 640 };
const DAY_MS = 24 * 60 * 60 * 1000;

/** A day on the calendar in India, where the member of this test lives. */
function indianDate(daysAgo: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    Date.now() - daysAgo * DAY_MS,
  );
}

test('a member keeps moods, practices and a journal that nobody else can open', async ({
  page,
  browser,
}) => {
  test.slow();
  const { userId } = await signInAsNewMember(page, 'tracker');
  await arrangeProfile(userId, 'Asha Rao', 'Asia/Kolkata');

  await test.step('nothing opens before consent', async () => {
    await page.goto('/tracking/journal/new');
    await expect(page.getByRole('heading', { name: 'First, your consent' })).toBeVisible();
    await expect(page.getByRole('checkbox')).not.toBeChecked();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Agree and continue' }).click();
    await expect(page.getByRole('link', { name: /^Journal/ })).toBeVisible();
  });

  await test.step('a check-in, with the keyboard', async () => {
    await page.getByRole('link', { name: /^Mood/ }).click();
    await expect(page.getByText('Nothing noted in this month.')).toBeVisible();
    const mood = page.getByRole('slider', { name: 'Mood' });
    await mood.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(mood).toHaveValue('7');
    await page.getByLabel(/What did you do/).fill('walk, meditation');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    await expect(page.getByRole('img', { name: /^Mood: 7 on average, over 1 day/ })).toBeVisible();
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
    await expectNoAccessibilityViolations(page);
  });

  await test.step('an earlier day, but never a later one', async () => {
    await page.goto(`/tracking/mood?date=${indianDate(-1)}`);
    await expect(page.getByRole('heading', { name: 'How are you today?' })).toBeVisible();
    await page.goto(`/tracking/mood?date=${indianDate(40)}`);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    await page.getByRole('button', { name: 'Delete this day' }).click();
    await page.getByRole('button', { name: 'Yes, delete it' }).click();
    await expect(page.getByText('The day has been deleted.')).toBeVisible();
  });

  await test.step('a practice and its streak', async () => {
    await page.goto('/tracking/practices');
    await page.getByRole('link', { name: 'Add a practice' }).click();
    await page.getByLabel('Name').fill('Morning meditation');
    await page.getByRole('button', { name: 'Add practice' }).click();
    await expect(page.getByText('No streak yet')).toBeVisible();
    await page.getByRole('link', { name: 'Morning meditation' }).click();
    expect(await page.title()).not.toContain('Morning meditation');

    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText(/^Added\./)).toBeVisible();
    await page.getByLabel('Date').fill(indianDate(1));
    await page.getByText('How it felt (optional)').click();
    await page.getByLabel('Peace').selectOption('9');
    await page.getByLabel('Insights').fill('Thoughts pass.');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText('Thoughts pass.')).toBeVisible();
    await expect(page.getByText('15 minutes · Peace 9 of 10')).toBeVisible();
    await expect(page.getByText('2 days in a row')).toHaveCount(2);
    await expectNoAccessibilityViolations(page);

    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Your practice has been saved.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Add a session' })).toHaveCount(0);
  });

  let entryPath = '';
  await test.step('a journal entry, on a phone', async () => {
    await page.setViewportSize(PHONE);
    await page.goto('/tracking/journal');
    await page.getByRole('link', { name: 'Write an entry' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Write something first.')).toBeVisible();
    await page.getByLabel('Your words').fill('आज मन शांत है। <script>alert(1)</script>');
    // Changing one's mind about the kind, and back, loses nothing.
    await page.getByText('Gratitude list').click();
    await expect(page.getByLabel('Your words')).toBeHidden();
    await page.getByText('Free writing').click();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Your entry has been saved.')).toBeVisible();
    await expect(page.getByText('आज मन शांत है। <script>alert(1)</script>')).toBeVisible();
    entryPath = new URL(page.url()).pathname;
    expect(decodeURIComponent(page.url())).not.toContain('शांत');
    expect(await page.title()).toBe('Journal entry · Spiriteal');
  });

  await test.step('changed into a gratitude list', async () => {
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByText('Gratitude list').click();
    await page.getByLabel('Gratitude 1', { exact: true }).fill('Rain');
    await page.getByLabel('Gratitude 3', { exact: true }).fill('My sister');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: /^(Rain|My sister)$/ })).toHaveCount(
      2,
    );
    await expectNoAccessibilityViolations(page);
  });

  await test.step('the home page says what is still open today', async () => {
    await page.goto('/dashboard');
    await expect(page.getByText('You noted how you are feeling')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
  });

  await test.step('nobody else can open the entry', async () => {
    const other = await (await browser.newContext()).newPage();
    await signInAsNewMember(other, 'curious');
    await other.goto('/tracking');
    await other.getByRole('checkbox').click();
    await other.getByRole('button', { name: 'Agree and continue' }).click();
    await expect(other.getByRole('link', { name: /^Journal/ })).toBeVisible();
    for (const path of [entryPath, `${entryPath}/edit`]) {
      await other.goto(path);
      await expect(other.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    }
  });

  await test.step('delete it for good', async () => {
    await page.goto(entryPath);
    await page.getByRole('button', { name: 'Delete entry' }).click();
    await expect(page.getByText(/will be deleted for good/)).toBeVisible();
    await page.getByRole('button', { name: 'Yes, delete it' }).click();
    await expectAnnounced(page, 'The entry has been deleted.');
    // Not even the browser's Back button brings it back.
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await page.goto(entryPath);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
