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
