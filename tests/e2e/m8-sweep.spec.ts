import { test, expect, type Page } from '@playwright/test';

// Read-only sweep: every main page, in both themes and on a phone, loads without page errors
// and without sideways scroll. It must not change shared demo state.
const PAGES = ['/', '/workflows', '/workflows/nda', '/workflows/nda?tab=runs', '/workflows/nda?tab=improve', '/workflows/nda?tab=settings', '/workflows/stmt', '/access', '/access?tab=permissions', '/access?tab=knows', '/access?tab=activity', '/chat'];

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
}

for (const [label, size, theme] of [
  ['desktop dark', { width: 1440, height: 900 }, 'dark'],
  ['desktop light', { width: 1440, height: 900 }, 'light'],
  ['phone', { width: 390, height: 844 }, 'dark'],
] as const) {
  test(`every page loads cleanly: ${label}`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await signIn(page);
    for (const path of PAGES) {
      await page.goto(path);
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await expect(page.locator('h1, h2').filter({ visible: true }).first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `sideways scroll on ${path}`).toBeLessThanOrEqual(1);
      if (process.env.SWEEP_SHOTS) await page.screenshot({ path: `${process.env.SWEEP_SHOTS}/${label.replace(' ', '-')}${path.replace(/[/?=]/g, '_')}.png`, fullPage: true });
    }
    expect(errors).toEqual([]);
  });
}
