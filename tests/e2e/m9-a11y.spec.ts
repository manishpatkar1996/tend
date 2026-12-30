import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Read-only accessibility check on the main pages: no serious or critical axe violations.
const PAGES = ['/', '/workflows', '/workflows/nda', '/workflows/nda?tab=runs', '/workflows/nda?tab=settings', '/access', '/access?tab=permissions', '/chat', '/workflows/new', '/skills/nda'];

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

// Alex's Adoption charts: every tab, both themes. The chart cells are focusable with a label, so they need a role that allows one.
test('Adoption has no serious accessibility problems', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  await page.context().addCookies([{ name: 'tend_persona', value: 'alex', url: new URL(page.url()).origin }]);
  const found: string[] = [];
  for (const [path, theme] of [['/adoption', 'dark'], ['/adoption?tab=funnel', 'dark'], ['/adoption?tab=quality', 'dark'], ['/adoption?tab=people', 'dark'], ['/adoption?tab=lantern', 'dark'], ['/adoption', 'light']] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Adoption', exact: true })).toBeVisible();
    if (theme === 'light') await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.waitForTimeout(800);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) found.push(`${theme} ${path} ${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  }
  // A cell reads as its label: workflow, week and value.
  await page.goto('/adoption');
  await expect(page.getByRole('img', { name: /^Daily cash breaks, 3 Nov: \d+%$/ })).toBeVisible();
  expect(found, found.join('\n')).toEqual([]);
});

// Home and the new-chat page: headings in order, landmarks named apart, the Quality table's last column named.
test('landmarks, headings and table headers are clean on Home, chat and Quality', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  const found: string[] = [];
  const rules = ['landmark-unique', 'heading-order', 'empty-table-header'];
  for (const path of ['/', '/chat']) {
    await page.goto(path);
    await page.waitForTimeout(800);
    const r = await new AxeBuilder({ page }).withRules(rules).analyze();
    for (const v of r.violations) found.push(`${path} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  }
  await page.context().addCookies([{ name: 'tend_persona', value: 'alex', url: new URL(page.url()).origin }]);
  await page.goto('/adoption?tab=quality');
  await expect(page.getByRole('heading', { name: 'Adoption', exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  const r = await new AxeBuilder({ page }).withRules(rules).analyze();
  for (const v of r.violations) found.push(`quality ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  expect(found, found.join('\n')).toEqual([]);
});

// Keyboard users can see where they are: the message box and Add work on Home show focus.
test('the composer and Add work show focus from the keyboard', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  const composer = page.locator('.composer').filter({ visible: true }).first();
  const border = () => composer.evaluate((el) => getComputedStyle(el).borderTopColor);
  const before = await border();
  // Tab into the message box from the control before it.
  await page.getByRole('textbox', { name: 'Message' }).filter({ visible: true }).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: 'Message' }).filter({ visible: true })).toBeFocused();
  await expect.poll(border).not.toBe(before);
  // Add work sits inside the work map, whose bubbles draw their own focus; the button keeps the usual ring.
  const add = page.getByRole('link', { name: 'Add work' }).filter({ visible: true });
  await page.getByText('Week', { exact: true }).filter({ visible: true }).first().focus();
  await page.keyboard.press('Tab');
  await expect(add).toBeFocused();
  expect(await add.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
});
