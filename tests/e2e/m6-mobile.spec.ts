import { test, expect, allowPageError, type Page } from './fixtures';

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
  // Today sits below the progress tiles on a phone.
  await page.locator('[data-task="in-lark"] .qrowact button').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-task="in-lark"] .qrowact button')).toBeInViewport();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.locator('.side').getByRole('link', { name: 'Workflows' })).toBeInViewport();
  await page.getByRole('button', { name: 'Close menu' }).click({ position: { x: 360, y: 400 } });
  await expect(page.locator('.side').getByRole('link', { name: 'Workflows' })).not.toBeInViewport();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.locator('.side').getByRole('link', { name: 'Workflows' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Workflows' })).toBeVisible();
  await expect(page.locator('.side').getByRole('link', { name: 'Access' })).not.toBeInViewport();
});

test('Phone: a link to a workflow tab opens with that tab in view, below the steps', async ({ page }) => {
  await signIn(page);
  // Lantern's "Change or turn off the rule" and the Open Settings lesson land here.
  await page.goto('/workflows/daily-cash-breaks?tab=settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Daily cash breaks' })).toBeAttached();
  await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute('aria-selected', 'true');
  const rules = page.getByRole('region', { name: 'Input rules' });
  await expect(rules).toBeInViewport();
  // Nothing sits on top of it (the steps used to stay stuck to the top and cover the tabs).
  const onTop = await rules.getByRole('heading', { name: 'Rules on the inputs' }).evaluate((h) => {
    const r = h.getBoundingClientRect();
    return h.contains(document.elementFromPoint(r.left + 10, r.top + r.height / 2));
  });
  expect(onTop).toBe(true);
  // Without a tab, the page opens at the top as before.
  await page.goto('/workflows/daily-cash-breaks');
  await expect(page.getByRole('heading', { level: 1, name: 'Daily cash breaks' })).toBeInViewport();
});

test('A workflow, skill or chat that doesn\u2019t exist shows a page with a way back', async ({ page }) => {
  // Leaving a not-found page: Next reports React #419 for the boundary it finished on the client.
  allowPageError(/#419/);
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

test('Phone: each setup step opens at the top, and skipping keeps setup on Home', async ({ page }) => {
  await signIn(page);
  await page.goto('/onboarding');
  // The opening picture's work names are readable on a phone (beside the dots they shrank to about 6 px).
  const picture = page.getByRole('img', { name: /Four weeks of work/ });
  await expect(picture).toHaveCount(1);
  const sizes = await picture.locator('text').evaluateAll((ts) => ts.map((t) => {
    const el = t as SVGTextElement;
    return parseFloat(getComputedStyle(el).fontSize) * el.ownerSVGElement!.getScreenCTM()!.a;
  }));
  expect(sizes).toHaveLength(10);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(9);
  await page.getByRole('button', { name: 'Show me my work' }).click();
  await page.getByRole('button', { name: 'Look through my last 30 days' }).click();
  await expect(page.getByRole('heading', { name: 'Here\u2019s the work you do' })).toBeVisible({ timeout: 10000 });
  // The button sits far down the page on a phone; the next step still starts at its heading.
  await page.getByRole('button', { name: 'That\u2019s my work' }).click();
  await expect(page.getByRole('heading', { name: 'Tend can do part of it' })).toBeInViewport();
  await page.getByRole('button', { name: 'See how it gets better' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'See how it gets better' }).click();
  await expect(page.getByRole('heading', { name: 'It gets better' })).toBeInViewport();
  // Skip for now changes nothing: Home still offers setup.
  await page.locator('.obseg').nth(3).click();
  await page.getByRole('link', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: /Good morning, Sarah/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Set up my workflows' })).toBeVisible();
});

test('Phone: the Lantern button shows a Lantern scrolled out of sight before it closes it; menus stay on screen', async ({ page }) => {
  // As Mike, so Sarah's story is untouched.
  await signIn(page);
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  // The + menu keeps inside the screen, long file names included.
  const plus = page.locator('.attachmenu').filter({ visible: true });
  const pb = (await plus.boundingBox())!;
  expect(pb.x).toBeGreaterThanOrEqual(0);
  expect(pb.x + pb.width).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: /Halden_Prime/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  const lantern = page.getByRole('complementary', { name: 'Lantern' });
  await expect(lantern).toContainText('The EUR statement hadn\u2019t arrived');
  // The status menu on a line opens leftwards from the status, inside the screen.
  await page.locator('.review [data-check="fx"] .st').click();
  const menu = page.locator('.review .menu');
  const mb = (await menu.boundingBox())!;
  expect(mb.x + mb.width).toBeLessThanOrEqual(390);
  await page.keyboard.press('Escape');
  await page.locator('.review .count').click();
  // On a phone Lantern sits in the chat below the review. Scrolled up to the review, the button brings it into view.
  await page.locator('.scrollarea').filter({ visible: true }).evaluate((e) => e.scrollTo(0, 0));
  await expect(lantern).not.toBeInViewport();
  const lanBtn = page.locator('.chathead .lanbtn').filter({ visible: true });
  await lanBtn.click();
  await expect(lantern.getByText('What happened')).toBeInViewport();
  await expect(lanBtn).toHaveAttribute('aria-pressed', 'true');
  // In view, the same button closes it, and opens it again where she can see it.
  await lanBtn.click();
  await expect(lantern).toHaveCount(0);
  await page.locator('.scrollarea').filter({ visible: true }).evaluate((e) => e.scrollTo(0, 0));
  await lanBtn.click();
  await expect(lantern.getByText('What happened')).toBeInViewport();
});

test.describe('on a touch phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('Phone: Home\u2019s work opens on Lanes, tab rows fade where they\u2019re cut off, the chat header takes three rows', async ({ page }) => {
    await signIn(page);
    // The map's labels are too small to read on a phone: Your work opens on Lanes; Map still works, and says Tap.
    const work = page.locator('section.cloud').filter({ visible: true });
    await expect(work.getByRole('tab', { name: 'Lanes' })).toHaveAttribute('aria-selected', 'true');
    await expect(work).toContainText('Daily cash breaks');
    await work.getByRole('tab', { name: 'Map' }).click();
    await expect(work).toContainText('Tap a bubble to open its workflow.');
    // A tab row cut off at the right fades there until it's scrolled to the end.
    await page.goto('/access');
    const tabs = page.locator('.tabs').filter({ visible: true });
    const fade = () => tabs.evaluate((e) => parseFloat(getComputedStyle(e).getPropertyValue('--tabfade')) || 0);
    await expect.poll(fade).toBeGreaterThan(30);
    await tabs.evaluate((e) => e.scrollTo(e.scrollWidth, 0));
    await expect.poll(fade).toBeLessThan(2);
    // The chat header: the title, then the workflow and Lantern on one row, then the stages (it used to take four rows).
    await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
    await page.goto('/chat');
    await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
    await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
    await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
    await page.getByRole('button', { name: 'Match the statement' }).click();
    await expect(page.locator('.review .count')).toBeVisible();
    const head = page.locator('.chathead').filter({ visible: true });
    const chip = (await head.locator('.wfchip').boundingBox())!;
    const lan = (await head.locator('.lanbtn').boundingBox())!;
    expect(Math.abs(chip.y + chip.height / 2 - (lan.y + lan.height / 2))).toBeLessThan(4);
    expect((await head.boundingBox())!.height).toBeLessThan(120);
  });
});

test('Phone: Adoption\u2019s heat grids fit the screen as Alex, with every other week labelled', async ({ page }) => {
  await signIn(page);
  await page.context().addCookies([{ name: 'tend_persona', value: 'alex', url: new URL(page.url()).origin }]);
  for (const path of ['/adoption', '/adoption?tab=funnel']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Adoption', exact: true })).toBeVisible();
    const grid = page.locator('.heatgrid').filter({ visible: true }).first();
    await grid.scrollIntoViewIfNeeded();
    // The latest week's cells (with their values) used to run past the right edge.
    const right = await grid.evaluate((g) => Math.max(...[...g.querySelectorAll('.heatcell')].map((c) => c.getBoundingClientRect().right)));
    expect(right).toBeLessThanOrEqual(390);
    // Labels don't run together: only every other one shows, the latest included.
    const shown = await grid.evaluate((g) => [...g.querySelectorAll('.heatcol')].filter((c) => getComputedStyle(c).visibility !== 'hidden').map((c) => c.textContent));
    const all = await grid.locator('.heatcol').allTextContents();
    expect(shown.length).toBe(Math.ceil(all.length / 2));
    expect(shown.at(-1)).toBe(all.at(-1));
  }
});

// A tab row that scrolls sideways used to open at its start, so a link to a later tab showed that tab's content
// under a row of unpicked tabs (Alex's Home opens Adoption on People and opportunities).
test('Phone: a link to a later tab opens with that tab in sight in its row', async ({ page }) => {
  await signIn(page);
  const inSight = async (name: string) => {
    const tab = page.getByRole('tab', { name, exact: true }).filter({ visible: true });
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => tab.evaluate((t) => { const b = t.getBoundingClientRect(); return b.left >= 0 && b.right <= window.innerWidth; })).toBe(true);
  };
  await page.goto('/access?tab=activity');
  await expect(page.getByRole('heading', { level: 1, name: 'Access' })).toBeVisible();
  await inSight('Activity');
  // Back to the first tab by keyboard: the row scrolls back with it.
  await page.getByRole('tab', { name: 'Activity' }).focus();
  await page.keyboard.press('Home');
  await inSight('Connections');
  await page.context().addCookies([{ name: 'tend_persona', value: 'alex', url: new URL(page.url()).origin }]);
  for (const [path, name] of [['/adoption?tab=people', 'People and opportunities'], ['/adoption?tab=lantern', 'Lantern']]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Adoption', exact: true })).toBeVisible();
    await inSight(name);
    // Only the row moves: the page itself still opens at the top.
    expect(await page.locator('.scrollarea').filter({ visible: true }).first().evaluate((e) => e.scrollTop)).toBe(0);
  }
});

test('Phone: the new-chat page\u2019s work rows put their action in one place; the procedure box uses the card\u2019s width', async ({ page }) => {
  await signIn(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  // Each row's action sits under its title and tags (one row used to show it on the right, another below).
  const rows = page.locator('.ecrow').filter({ visible: true });
  expect(await rows.count()).toBeGreaterThan(1);
  for (const row of await rows.all()) {
    const t = (await row.locator('.t').boundingBox())!;
    const a = (await row.locator('.desc').boundingBox())!;
    expect(a.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
  }
  await page.goto('/workflows/new');
  const box = page.getByLabel('Procedure text');
  const panel = (await page.getByRole('region', { name: 'From your procedure' }).boundingBox())!;
  expect((await box.boundingBox())!.width).toBeGreaterThan(panel.width * 0.8);
});

// The message box used to stay one line high: on a phone a four-line message showed only its last line, and the chat's own
// placeholder was cut at "type @ for". Other boxes cut their example mid-word (Add a rule at every width).
test('Phone: the message box grows with what she types, and each box shows its whole example', async ({ page }) => {
  await signIn(page);
  const box = page.locator('#composer-input').filter({ visible: true });
  const size = () => box.evaluate((e) => ({ h: e.clientHeight, sh: e.scrollHeight }));
  const oneLine = (await size()).h;
  await box.fill('Rachel Kim clears anything over $1,000,000, so loop her in. The Halden desk sends instructions by fax on Fridays, so check those by hand.');
  await expect.poll(async () => { const s = await size(); return s.h >= s.sh && s.h > oneLine * 2; }).toBe(true);
  await box.fill('');
  await expect.poll(async () => (await size()).h).toBe(oneLine);
  // A long placeholder wraps onto a second line instead of being cut.
  await page.goto('/chat');
  await expect(page.getByRole('heading', { level: 1, name: /What\u2019s next/ })).toBeVisible();
  await expect.poll(async () => { const s = await size(); return s.h >= s.sh && s.h > oneLine; }).toBe(true);
  // One-line boxes: the placeholder fits inside the box.
  const fits = (sel: string) => page.locator(sel).filter({ visible: true }).evaluate((el) => {
    const i = el as HTMLInputElement; const s = getComputedStyle(i); const c = document.createElement('canvas').getContext('2d')!;
    c.font = `${s.fontSize} ${s.fontFamily}`;
    return c.measureText(i.placeholder).width <= i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  });
  await page.goto('/workflows/daily-cash-breaks?tab=settings');
  await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute('aria-selected', 'true');
  expect(await fits('input[aria-label="Add a rule"]')).toBe(true);
  await page.goto('/workflows/daily-cash-breaks?tab=improve');
  await expect(page.getByRole('tab', { name: 'Improve' })).toHaveAttribute('aria-selected', 'true');
  expect(await fits('input[aria-label="Add a preference"]')).toBe(true);
});
