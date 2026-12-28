import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Read-only accessibility check on the main pages: no serious or critical axe violations.
const PAGES = ['/', '/workflows', '/workflows/nda', '/workflows/nda?tab=settings', '/access', '/access?tab=permissions', '/chat', '/workflows/new', '/skills/nda'];

test('main pages have no serious accessibility problems', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  const found: string[] = [];
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForTimeout(600);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) {
      found.push(`${path} ${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    }
  }
  // The light theme too, on the busiest pages.
  for (const path of ['/', '/workflows/nda', '/access']) {
    await page.goto(path);
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) found.push(`light ${path} ${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  }
  expect(found, found.join('\n')).toEqual([]);
});
