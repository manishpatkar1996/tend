import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page).toHaveURL(/\/$/);
}

// Nothing on a page should make the phone screen scroll sideways (tab rows and tables scroll on their own).
async function noSideScroll(page: Page) {
  const over = await page.evaluate(() => [...document.querySelectorAll('.scrollarea')].filter((e) => (e as HTMLElement).offsetParent).map((e) => e.scrollWidth - e.clientWidth));
  expect(Math.max(0, ...over)).toBeLessThanOrEqual(1);
}

test('Phone: pages fit the screen and the menu opens and closes', async ({ page }) => {
  await signIn(page);
  await expect(page.locator('.top')).toContainText('Sarah, Monday');
  for (const [url, heading] of [['/', 'Good morning, Sarah'], ['/chat', /What\u2019s next/], ['/workflows', 'Workflows'], ['/workflows/nda', 'Daily cash breaks'], ['/skills/nda', 'Match and explain cash breaks'], ['/access', 'Access'], ['/adoption?tab=people', 'Adoption']] as [string, string | RegExp][]) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await noSideScroll(page);
  }
  await page.goto('/');
  // In the first week the work cloud comes first; Today is one scroll down.
  await page.locator('[data-task="in-lark"] button').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-task="in-lark"] button')).toBeInViewport();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.locator('.side').getByRole('link', { name: 'Workflows' })).toBeInViewport();
  await page.getByRole('button', { name: 'Close menu' }).click({ position: { x: 360, y: 400 } });
  await expect(page.locator('.side').getByRole('link', { name: 'Workflows' })).not.toBeInViewport();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.locator('.side').getByRole('link', { name: 'Workflows' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Workflows' })).toBeVisible();
  await expect(page.locator('.side').getByRole('link', { name: 'Access' })).not.toBeInViewport();
});

test('A workflow, skill or chat that doesn\u2019t exist shows a page with a way back', async ({ page }) => {
  await signIn(page);
  for (const url of ['/workflows/nope', '/skills/nope', '/chat/999999']) {
    await page.goto(url);
    await expect(page.getByRole('heading', { name: 'That page isn\u2019t here' })).toBeVisible();
  }
  await page.getByRole('link', { name: 'Go to Home' }).click();
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' })).toBeVisible();
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: 'That page isn\u2019t here' })).toBeVisible();
});
