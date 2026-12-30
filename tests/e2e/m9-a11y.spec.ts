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

// Keyboard focus goes into what opens and comes back when it closes: Today's side sheet, the chat's Lantern, the workflow's Lantern.
test('keyboard focus stays in the Today sheet and Lantern, and comes back when they close', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  // Today's sheet is modal: Tab wraps inside it, and Escape gives focus back to the item that opened it.
  const item = page.locator('[data-task="in-lark"] .qopen').filter({ visible: true });
  await item.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(sheet.getByRole('button', { name: 'Not mine' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(sheet.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(item).toBeFocused();

  // The workflow page's Lantern: focus moves in, Close and Escape bring it back to the button.
  await page.goto('/workflows/nda');
  const wfBtn = page.locator('.lanbtn').filter({ visible: true }).first();
  await wfBtn.focus();
  await page.keyboard.press('Enter');
  const wfLan = page.getByRole('complementary', { name: 'Lantern' });
  await expect(wfLan).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(wfLan.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(wfLan).toHaveCount(0);
  await expect(wfBtn).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(wfLan).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(wfLan).toHaveCount(0);
  await expect(wfBtn).toBeFocused();

  // The chat's Lantern, as Mike so Sarah's story is untouched. It opens by itself on a stuck run without taking focus.
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Halden_Prime/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  const lan = page.getByRole('complementary', { name: 'Lantern' });
  await expect(lan).toContainText('The EUR statement hadn\u2019t arrived');
  await expect(lan).not.toBeFocused();
  // The button keeps focus while it works (it used to disable itself and drop focus to the page).
  const lanBtn = page.locator('.chathead .lanbtn').filter({ visible: true });
  await lanBtn.focus();
  await page.keyboard.press('Enter');
  await expect(lan).toHaveCount(0);
  await expect(lanBtn).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(lan).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(lan.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(lan).toHaveCount(0);
  await expect(lanBtn).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(lan).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(lan).toHaveCount(0);
  await expect(lanBtn).toBeFocused();
  // The chat's title is the page's main heading, and headings go down one level at a time.
  const r = await new AxeBuilder({ page }).withRules(['page-has-heading-one', 'heading-order']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
});
