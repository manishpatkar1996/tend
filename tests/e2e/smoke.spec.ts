import { test, expect, type Page } from '@playwright/test';

/** Mike isn't in the switcher; tests still view as him (his data keeps Sarah's story untouched). */
async function viewAsMike(page: Page) {
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/');
}

test('password gate, then Sarah sees Monday on Home', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByText('That password isn’t right.')).toBeVisible();
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' })).toBeVisible();
  await expect(page.getByText('Northbridge Custody: Fund A cash statement')).toBeVisible();
  await expect(page.locator('[data-task="in-lark"]').getByText('Daily cash breaks')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What Tend learned' })).toBeVisible();
});

test('the switcher shows Sarah and Alex; Mike\u2019s work is still there as a teammate\u2019s', async ({ page, context }) => {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  const views = page.getByRole('group', { name: 'View as' }).filter({ visible: true });
  await expect(views.getByRole('button')).toHaveText([/Sarah/, /Alex/]);
  await viewAsMike(page);
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
  await expect(page.getByText('Northbridge Custody: Fund C cash statement')).toBeVisible();
  await page.getByRole('button', { name: /Sarah/ }).click();
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' })).toBeVisible();
  void context;
});

test('workflows page lists the seeded workflows', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await page.getByRole('link', { name: 'Workflows' }).first().click();
  await expect(page.getByRole('tab', { name: 'My workflows (6)' })).toBeVisible();
  await expect(page.locator('[data-workflow="nda"]').getByText('Match and explain cash breaks')).toBeVisible();
});

test('health check is public and reports the seed', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.ok).toBe(true);
  expect(body.personas).toBe(3);
  expect(body.workflows).toBe(6);
  expect(body.llm).toBe('mock');
});

test('the night endpoint needs the cron secret', async ({ request }) => {
  const res = await request.get('/api/night');
  expect(res.status()).toBe(401);
});
