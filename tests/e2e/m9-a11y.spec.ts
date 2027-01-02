import { test, expect } from './fixtures';
import AxeBuilder from '@axe-core/playwright';

// Read-only accessibility check on the main pages: no serious or critical axe violations.
const PAGES = ['/', '/workflows', '/workflows?tab=all', '/workflows/nda', '/workflows/nda?tab=runs', '/workflows/nda?tab=settings', '/access', '/access?tab=permissions', '/chat', '/workflows/new', '/skills/nda'];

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
  for (const [path, theme] of [['/adoption', 'dark'], ['/adoption?tab=funnel', 'dark'], ['/adoption?tab=quality', 'dark'], ['/adoption?tab=people', 'dark'], ['/adoption?tab=lantern', 'dark'], ['/adoption?tab=measure', 'dark'], ['/adoption', 'light'], ['/adoption?tab=funnel', 'light'], ['/adoption?tab=quality', 'light'], ['/adoption?tab=people', 'light'], ['/adoption?tab=lantern', 'light'], ['/adoption?tab=measure', 'light']] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Adoption', exact: true })).toBeVisible();
    if (theme === 'light') await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    // Wait for the cells to finish fading in: axe can't check contrast mid-animation, and skipped the light theme's 58%.
    await page.waitForTimeout(1600);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    for (const v of r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) found.push(`${theme} ${path} ${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  }
  // A cell reads as its label: workflow, week and value.
  await page.goto('/adoption');
  await expect(page.getByRole('img', { name: /^Daily cash breaks, 3 Nov: \d+%$/ })).toBeVisible();
  expect(found, found.join('\n')).toEqual([]);
});

// The skills tables and Home's week are tables to a screen reader: column headers, a link that is still a link, and words where the screen shows dots.
test('the skills tables and Home\u2019s week read as tables', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  // Home's Week view: each workflow's name heads its row and stays a link; a dot reads as what it means.
  await page.getByRole('tab', { name: 'Week' }).filter({ visible: true }).click();
  const week = page.getByRole('table', { name: 'Your work across the week' });
  await expect(week.getByRole('columnheader', { name: 'Mon' })).toBeVisible();
  const row = week.getByRole('row', { name: /^Daily cash breaks/ });
  await expect(row.getByRole('rowheader').getByRole('link', { name: 'Daily cash breaks' })).toBeVisible();
  await expect(row.getByRole('cell').first()).toHaveText('Done with Tend');
  await expect(week.getByRole('row', { name: /^Corporate action breaks/ }).getByRole('cell', { name: 'No skill yet' })).toHaveCount(1);
  let r = await new AxeBuilder({ page }).include('.cloud').withTags(['wcag2a', 'wcag2aa', 'best-practice']).analyze();
  expect(r.violations.map((v) => `week ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  // Mike opens on My skills: a table with named columns and a cell per value, also when the search finds nothing.
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/workflows');
  const mine = page.getByRole('table', { name: 'My skills' });
  await expect(mine.getByRole('columnheader', { name: 'Your runs' })).toBeVisible();
  await expect(mine.getByRole('columnheader', { name: 'Try it' })).toHaveCount(1);
  await expect(mine.getByRole('row', { name: /^Match and explain cash breaks/ }).getByRole('cell').getByRole('link', { name: 'Try Match and explain cash breaks' })).toBeVisible();
  await page.locator('#skill-search').filter({ visible: true }).fill('nothing like this');
  await expect(mine.getByRole('cell', { name: 'No skills match.' })).toBeVisible();
  r = await new AxeBuilder({ page }).include('.stable').withTags(['wcag2a', 'wcag2aa', 'best-practice']).analyze();
  expect(r.violations.map((v) => `skills ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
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
  // J and K walk the list only when the sheet is closed; inside it they leave focus where it is.
  await page.keyboard.press('j');
  await expect(sheet.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(item).toBeFocused();
  // A waiting item with nothing for Tend to do offers Chase in its sheet too, not only on the row.
  await page.locator('[data-task="w-orb"] .qopen').filter({ visible: true }).click();
  await sheet.getByRole('button', { name: 'Chase' }).click();
  await expect(sheet.locator('.chase')).toContainText('checking in on \u201cBreak over $1M on Fund B\u201d');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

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
  // It doesn't take focus, so a screen reader is told it opened, with the review it came with.
  await expect(page.getByRole('status').filter({ hasText: /Halden Prime statement is matched: .* Lantern opened beside the chat\. This run got stuck\. The EUR statement hadn\u2019t arrived/ })).toHaveCount(1);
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

// Sarah corrects lines and moves between tabs by keyboard: the review's menus, every tab row, the message box's menus.
test('the review menus, tab rows and the + menu work by keyboard', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  // Tab rows: arrows pick the next tab (and the address follows on the workflow page); Home and End go to the ends.
  await page.goto('/workflows/nda');
  const overview = page.getByRole('tab', { name: 'Overview' }).filter({ visible: true });
  await overview.focus();
  await page.keyboard.press('ArrowRight');
  const runs = page.getByRole('tab', { name: 'Runs' }).filter({ visible: true });
  await expect(runs).toBeFocused();
  await expect(runs).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/tab=runs/);
  await expect(overview).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('Home');
  await expect(overview).toBeFocused();
  await expect(overview).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab').filter({ visible: true }).last()).toHaveAttribute('aria-selected', 'true');

  // As Mike, so Sarah's story is untouched.
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  // The + menu opens and closes from the keyboard.
  const plus = page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true });
  await plus.focus();
  await page.keyboard.press('Enter');
  await expect(plus).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.attachmenu')).toHaveCount(0);
  await expect(plus).toBeFocused();
  await plus.click();
  await page.getByRole('button', { name: /Halden_Prime/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toBeVisible();
  // The status menu opens on the current status; arrows move; Escape gives focus back to the status.
  const row = page.locator('.review [data-check="fx"]');
  const st = row.locator('.st');
  await st.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Change to' });
  await expect(menu.locator('[aria-checked="true"]')).toBeFocused();
  const open = await new AxeBuilder({ page }).include('.review').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(open.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  await page.keyboard.press('End');
  await expect(menu.getByRole('menuitemradio', { name: 'Escalate' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(menu.getByRole('menuitemradio', { name: 'Open' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(st).toBeFocused();
  // Choosing a status changes it and leaves focus on the status.
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(st).toHaveText('Open');
  await expect(st).toBeFocused();
  await expect(row).toContainText('edited');
  // The flag menu opens on its first reason; Escape gives focus back to the flag.
  const flag = row.getByRole('button', { name: 'Not right' });
  await flag.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu', { name: 'Not right because' }).getByRole('menuitem', { name: 'Missed something' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(flag).toBeFocused();
});

// Sarah reviews by keyboard: J and K between lines, E and F open a line's menus, A accepts and focus moves to the next step.
test('keyboard review: J, K, E, F and A in the review', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  // As Mike, so Sarah's story is untouched.
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toBeVisible();
  await expect(page.locator('.review .keys')).toContainText('J K to move between lines');
  const st = page.locator('.review .rrow .st');
  // With nothing focused, J starts on the first line; J and K move.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('j');
  await expect(st.nth(0)).toBeFocused();
  await page.keyboard.press('j');
  await page.keyboard.press('j');
  await expect(st.nth(2)).toBeFocused();
  await page.keyboard.press('k');
  await expect(st.nth(1)).toBeFocused();
  // E opens the line's status menu; Escape closes it back to the status. F opens the flag menu.
  await page.keyboard.press('e');
  await expect(page.getByRole('menu', { name: 'Change to' }).locator('[aria-checked="true"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(st.nth(1)).toBeFocused();
  await page.keyboard.press('f');
  await expect(page.getByRole('menu', { name: 'Not right because' }).getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  // Focus is back on the line's flag (in the next frame) before A, which only works with focus in the review.
  await expect(page.locator('.review .rrow').nth(1).getByRole('button', { name: 'Not right' })).toBeFocused();
  // Escape gives focus back at once, so a key pressed straight after it still lands in the review (found with six people
  // using the demo at once: the next key used to beat the focus and reach the page).
  await page.keyboard.press('e');
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  await expect(st.nth(2)).toBeFocused();
  // A accepts, and focus moves to the next step instead of falling to the page.
  await page.keyboard.press('a');
  await expect(page.locator('.review .pill', { hasText: 'Accepted' })).toBeVisible();
  await expect(page.locator('.wrapcard').getByRole('button', { name: 'Draft a custodian query' })).toBeFocused();
  await expect(page.locator('.review .keys')).toHaveCount(0);
});

// Chat buttons that give way to their result, or stay disabled once used, keep a keyboard user's place.
test('keyboard focus stays near a chat button that disappears or disables when pressed', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  // As Mike, so Sarah's story is untouched.
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Halden_Prime/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  const press = async (name: string | RegExp, within = page.locator('.msgs')) => {
    const b = within.getByRole('button', { name }).first();
    await b.focus();
    await page.keyboard.press('Enter');
  };
  // Match the statement gives way to the review: focus goes to its first line.
  await press('Match the statement');
  await expect(page.locator('.review .rrow .st').first()).toBeFocused();
  // A Lantern step, once done, stays disabled: focus moves to the next step.
  const lan = page.getByRole('complementary', { name: 'Lantern' });
  // Daily cash breaks is Sarah's, so Mike isn't offered her 07:30 rule: Lantern says whose rules they are.
  await expect(lan.getByRole('button', { name: /Add a rule/ })).toHaveCount(0);
  await expect(lan).toContainText('Daily cash breaks is Sarah\u2019s workflow, so its input rules are Sarah\u2019s to change.');
  await press(/Draft a query/, lan);
  await expect(lan.getByRole('button', { name: 'Ask Tend about this run' })).toBeFocused();
  // Keep this right becomes Pinned: focus goes to Accept beside it.
  await press('Keep this right', page.locator('.review'));
  await expect(page.locator('.review').getByRole('button', { name: 'Accept', exact: true })).toBeFocused();
  // A wrap-up choice becomes its answer: focus goes to the card's next choice.
  await page.keyboard.press('Enter');
  const wrapFirst = page.locator('.wrapcard').getByRole('button').first();
  await expect(wrapFirst).toBeFocused();
  const chosen = (await wrapFirst.textContent()) ?? '';
  await page.keyboard.press('Enter');
  await expect(page.locator('.wrapcard').getByRole('button', { name: chosen, exact: true })).toHaveCount(0);
  await expect(page.locator('.wrapcard').getByRole('button').first()).toBeFocused();
  // With the mouse, focus isn't moved: the next click says where to go.
  await page.locator('.fbbar').getByRole('button', { name: 'Yes' }).click();
  await expect(page.locator('.fbbar').getByRole('button', { name: 'Yes' })).toHaveCount(0);
  await expect(page.locator('#composer-input').filter({ visible: true })).not.toBeFocused();
});

// A line's menu opened near the bottom of the chat comes fully into view, above the message box.
test('a status menu opened on the last line is scrolled into view', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/chat');
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toBeVisible();
  // Scroll so the first line sits at the bottom edge, then open its menu from the keyboard.
  const area = page.locator('.scrollarea').filter({ visible: true }).first();
  const st = page.locator('.review .rrow .st').first();
  await st.evaluate((el) => { const a = el.closest('.scrollarea')!; a.scrollTop += el.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom - 4; });
  await st.evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Change to' });
  await expect(menu.locator('[aria-checked="true"]')).toBeFocused();
  const box = (await area.boundingBox())!;
  const mb = (await menu.boundingBox())!;
  expect(mb.y + mb.height).toBeLessThanOrEqual(box.y + box.height + 1);
});

// Setup is a new person's first two minutes. Each step's button goes away with its step, so focus moves to the
// next step's heading (it used to drop to the page, and a keyboard user started again from the sidebar).
// Read-only: it never presses Go to Home, so Sarah's setup stays unfinished for the other tests.
test('setup: every step is clean for axe, and Enter carries focus to the next step', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  await page.goto('/onboarding');
  const found: string[] = [];
  const scan = async (step: string) => {
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.waitForTimeout(500);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'best-practice']).analyze();
      for (const v of r.violations) found.push(`${theme} ${step} ${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    }
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  };
  const heading = (name: string | RegExp) => page.getByRole('heading', { level: 1, name });
  await expect(heading('Most of your work has a pattern.')).toBeVisible();
  await scan('The idea');
  const press = async (button: string, next: string | RegExp) => {
    await page.getByRole('button', { name: button }).focus();
    await page.keyboard.press('Enter');
    await expect(heading(next)).toBeFocused();
  };
  await press('Show me my work', 'Connect, read only');
  await scan('Connect');
  await press('Look through my last 30 days', /Reading your last 30 days|Here’s the work you do/);
  // The scan ends on its own and says so to a screen reader.
  await expect(page.getByRole('status').filter({ hasText: 'Found 6 kinds of work' })).toBeAttached();
  await expect(heading('Here’s the work you do')).toBeVisible();
  // The next Tab lands on the first piece of work, not the sidebar.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('checkbox', { name: /Daily cash breaks/ })).toBeFocused();
  // Work she adds is a named checkbox too, and can be unticked (it was an unlabelled box that couldn't be).
  await page.getByLabel('Add work Tend missed').fill('Daily cash forecast for Treasury');
  await page.getByLabel('Add work Tend missed').press('Enter');
  const added = page.getByRole('checkbox', { name: /Daily cash forecast for Treasury/ });
  await expect(added).toBeChecked();
  await scan('Your work');
  await added.press('Space');
  await expect(added).not.toBeChecked();
  await expect(added).toBeFocused();
  await press('That’s my work', 'Tend can do part of it');
  await scan('What Tend can do');
  // Each card's times sit on one line at its foot, so the three line up side by side.
  const times = page.locator('.obtime');
  await expect(times).toHaveCount(3);
  const boxes = await times.evaluateAll((els) => els.map((e) => [Math.round(e.getBoundingClientRect().bottom), Math.round(e.querySelector('b')!.getBoundingClientRect().top)]));
  expect(new Set(boxes.map((b) => b.join(','))).size, JSON.stringify(boxes)).toBe(1);
  await press('See how it gets better', 'It gets better');
  await page.waitForTimeout(3800); // the loop lights up step by step
  await scan('It gets better');
  // Going back from the step bar moves focus too.
  await page.getByRole('button', { name: /Your work/ }).click();
  await expect(heading('Here’s the work you do')).toBeFocused();
  expect(found, found.join('\n')).toEqual([]);
});

// The source document opens on request, like Lantern: focus goes to the cited line, the text scrolls from the keyboard,
// and Escape or Close gives focus back to the quote or line link that opened it. As Mike, to keep off Sarah's story.
test('the source document takes focus on its cited line and gives it back when it closes', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toHaveText('9 matched, 2 explained, 1 open');
  const quote = page.locator('.review [data-check="fx"] .quote');
  await quote.focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('complementary', { name: 'Document' });
  await expect(panel.locator('.clause.hl')).toBeFocused();
  await expect(panel.locator('.clause.hl')).toHaveAttribute('aria-current', 'true');
  // The statement's text can be reached and scrolled by keyboard.
  await page.waitForTimeout(500);
  const axe = await new AxeBuilder({ page }).include('.docpanel').withTags(['wcag2a', 'wcag2aa', 'best-practice']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  await page.keyboard.press('Shift+Tab');
  await expect(panel.getByRole('region')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(quote).toBeFocused();
  // A line link in a reply: Close document puts focus back on the link.
  await page.locator('#composer-input').filter({ visible: true }).fill('Why is anything marked open?');
  await page.keyboard.press('Enter');
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('Wires (line 8)', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0, { timeout: 15000 });
  const link = reply.getByRole('button', { name: 'line 8' });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator('#cl-8')).toBeFocused();
  await panel.getByRole('button', { name: 'Close document' }).focus();
  await page.keyboard.press('Enter');
  await expect(panel).toHaveCount(0);
  await expect(link).toBeFocused();
});

// The sign-in page has a main landmark, and a wrong password is announced.
test('the sign-in page is one main landmark and announces a wrong password', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('main')).toContainText('Enter the password you were given.');
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'best-practice']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  await page.getByLabel('Password').fill('not-it');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('That password isn\u2019t right.');
});

test('settings switches and Core AI picks keep keyboard focus while they save', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  // As Mike, on his own connections, switched and switched back, so nothing shared changes.
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/access');
  await expect(page.getByRole('heading', { name: 'Access', level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const sw = page.getByRole('switch').filter({ visible: true }).first();
  const was = await sw.getAttribute('aria-checked');
  await sw.focus();
  await page.keyboard.press('Space');
  await expect(sw).toHaveAttribute('aria-checked', was === 'true' ? 'false' : 'true');
  await expect(sw).toBeFocused();
  await page.keyboard.press('Space');
  await expect(sw).toHaveAttribute('aria-checked', String(was));
  await expect(sw).toBeFocused();
  // As Alex: changing a team's pick by arrow key keeps focus on the select, then the pick goes back.
  await page.context().addCookies([{ name: 'tend_persona', value: 'alex', url: new URL(page.url()).origin }]);
  await page.goto('/adoption?tab=people');
  await expect(page.getByRole('heading', { name: 'Core AI picks' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  const legal = page.locator('#feed-Legal');
  const pick = await legal.inputValue();
  await legal.focus();
  await page.keyboard.press('ArrowDown');
  const saved = page.getByRole('region', { name: 'Core AI picks' }).locator('.pill', { hasText: 'Saved' });
  await expect(saved).toBeVisible();
  await expect(legal).not.toHaveValue(pick);
  await expect(legal).toBeFocused();
  await legal.selectOption(pick);
  await expect(legal).toHaveValue(pick);
  await expect(saved).toBeVisible();
});

// A button that gives way to what it did (a form, a message, drafted steps) takes a keyboard user there, not to the top of the page.
test('buttons that give way to a form, a message or drafted steps keep keyboard focus', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  // As Mike: nothing here saves anything.
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/skills/new');
  await expect(page.getByRole('heading', { name: 'New skill' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Describe', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.getByRole('button', { name: 'Paste', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('SKILL.md')).toBeFocused();

  await page.goto('/skills/nda');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Share with a colleague' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Link copied.' })).toBeFocused();

  await page.goto('/workflows/daily-cash-breaks');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Share with team' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Shared with Operations.' })).toBeFocused();

  await page.goto('/workflows/new');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Use the sample SSI procedure' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeFocused();
  // Trying it on past examples lands on the first example's button; marking one goes on to the next.
  await page.getByRole('button', { name: /Try it on \d past examples/ }).focus();
  await page.keyboard.press('Enter');
  const trial = page.getByRole('region', { name: 'Try it on past examples' });
  await expect(trial.getByRole('button').first()).toBeFocused();
  const second = trial.locator('[data-example="1"]').getByRole('button').first();
  await page.keyboard.press('Enter');
  await expect(trial.locator('[data-example="0"] .pill')).toBeVisible();
  await expect(trial.locator('[data-example="0"]').getByRole('button')).toHaveCount(0);
  await expect(second).toBeFocused();
});
