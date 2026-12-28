import { test, expect, type Page } from '@playwright/test';

/** Mike isn't in the switcher; tests still view as him (his data keeps Sarah's story untouched). */
async function viewAsMike(page: Page) {
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/');
}

// Uses Mike's data, so the story test's demo state is untouched.
async function loginAsMike(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page).toHaveURL(/\/$/);
  await viewAsMike(page);
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
}
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' }).filter({ visible: true });

test('Mike asks Tend to remember something, sees it in Access, then has it forgotten', async ({ page }) => {
  await loginAsMike(page);
  await box(page).fill('Remember that Northbridge sends the EUR statement after 07:00');
  await box(page).press('Enter');
  await expect(page.getByText('Saved to memory: Northbridge sends the EUR statement after 07:00')).toBeVisible();
  await page.getByRole('link', { name: 'See what Tend remembers' }).click();
  await expect(page.getByRole('heading', { name: 'Access' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Remembered from your chats' }).getByText('Northbridge sends the EUR statement after 07:00')).toBeVisible();

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
  await box(page).fill('Forget when Northbridge sends the EUR statement');
  await box(page).press('Enter');
  await expect(page.getByText('Deleted from memory: Northbridge sends the EUR statement after 07:00')).toBeVisible();
  await page.goto('/access?tab=knows');
  await expect(page.getByRole('heading', { name: 'Access' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Remembered from your chats' }).getByText('Northbridge sends the EUR statement after 07:00')).toHaveCount(0);
});

test('Mike uploads a PDF statement and runs the match on it', async ({ page }) => {
  await loginAsMike(page);
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByLabel('Upload a PDF').filter({ visible: false }).first().setInputFiles('tests/fixtures/corvid-statement.pdf');
  await expect(page.locator('.filechip').filter({ visible: true }).getByText('corvid-statement.pdf')).toBeVisible();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await expect(page.getByText('Found, instructions on file')).toBeVisible();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.getByText('Read 11 lines across 1 page')).toBeVisible();
  await expect(page.getByText(/mock mode, which reads uploaded PDFs/)).toBeVisible();
});
