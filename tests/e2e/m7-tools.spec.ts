import { test, expect, type Page } from '@playwright/test';

// Uses Mike's data, so the story test's demo state is untouched.
async function loginAsMike(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('button', { name: /Mike/ }).click();
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
}
const box = (page: Page) => page.getByRole('textbox', { name: 'Message' }).filter({ visible: true });

test('Mike asks Tend to remember something, sees it on his twin, then has it forgotten', async ({ page }) => {
  await loginAsMike(page);
  await box(page).fill('Remember that Quarry Systems sends invoices on the 25th');
  await box(page).press('Enter');
  await expect(page.getByText('Saved to memory: Quarry Systems sends invoices on the 25th')).toBeVisible();
  await page.getByRole('link', { name: 'See what Tend remembers' }).click();
  await expect(page.getByRole('heading', { name: 'Your twin' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Remembered from your chats' }).getByText('Quarry Systems sends invoices on the 25th')).toBeVisible();

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
  await box(page).fill('Forget when Quarry Systems sends invoices');
  await box(page).press('Enter');
  await expect(page.getByText('Deleted from memory: Quarry Systems sends invoices on the 25th')).toBeVisible();
  await page.goto('/twin');
  await expect(page.getByRole('region', { name: 'Remembered from your chats' }).getByText('Quarry Systems sends invoices on the 25th')).toHaveCount(0);
});

test('Mike uploads a PDF invoice and runs the check on it', async ({ page }) => {
  await loginAsMike(page);
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByLabel('Upload a PDF').filter({ visible: false }).first().setInputFiles('tests/fixtures/northgate-invoice.pdf');
  await expect(page.locator('.filechip').filter({ visible: true }).getByText('northgate-invoice.pdf')).toBeVisible();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await expect(page.getByText('Northgate Print Co isn\u2019t in the vendor list: treat it as a new vendor')).toBeVisible();
  await page.getByRole('button', { name: 'Check the invoice' }).click();
  await expect(page.getByText('Read 11 lines across 1 page')).toBeVisible();
  await expect(page.getByText(/mock mode, which reads uploaded PDFs/)).toBeVisible();
});
