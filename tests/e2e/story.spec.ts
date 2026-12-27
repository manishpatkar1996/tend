import { test, expect, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel(/password/i).fill('demo-pass');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/$/);
}
async function reset(page: Page) {
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByText('Brightline Consulting invoice').first()).toBeVisible();
}
const stage = (page: Page) => page.locator('.stages .stg.on');
// Next keeps the previous page mounted but hidden, so pick the visible control.
const btn = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true });

test('Monday: Brightline from Home through review, keeper and the vendor email', async ({ page }) => {
  await signIn(page);
  await reset(page);
  await page.locator('[data-task="in-lark"] button').click();
  await expect(page).toHaveURL(/\/chat\/c/);
  await expect(page.getByText('Checking the inputs')).toBeVisible();
  await expect(page.getByText('Coupa isn\u2019t connected, so I\u2019ll ask you')).toBeVisible();
  await expect(stage(page)).toHaveText('Inputs');
  await expect(page.locator('.recent', { hasText: 'Brightline Consulting invoice' })).toBeVisible();

  await page.getByRole('button', { name: 'Check the invoice' }).click();
  const review = page.locator('.review');
  await expect(review.locator('.count')).toHaveText('13 fine, 2 Amber, 0 Red');
  await expect(stage(page)).toHaveText('Your review');
  await review.locator('[data-check="terms"] .quote').click();
  await expect(page.locator('.docpanel .clause.hl')).toContainText('Net 15');
  await page.getByRole('button', { name: 'Close document' }).click();

  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Nothing needed changing. Saved as a keeper.')).toBeVisible();
  await page.getByRole('button', { name: 'Email the vendor' }).click();
  await expect(page.locator('.formcard', { hasText: 'Hi Dana' })).toBeVisible();
  await expect(page.getByText('Draft email to Brightline Consulting. Not sent.')).toBeVisible();
  await expect(stage(page)).toHaveText('Done');

  // A question in plain words gets an answer from the model (mock in tests), with the chat as context.
  await page.locator('#composer-input').filter({ visible: true }).fill('can you summarise where this is?');
  await page.keyboard.press('Enter');
  await expect(page.locator('.a', { hasText: '13 checks fine, 2 Amber, 0 Red. You accepted the review.' })).toBeVisible();

  // Memory: what Sarah says about how she works is remembered (Mem0 live, a local stand-in in tests) and shows on her twin.
  await page.locator('#composer-input').filter({ visible: true }).fill('Rachel Kim approves anything over $50,000, so loop her in.');
  await page.keyboard.press('Enter');
  await expect(page.locator('.a').filter({ visible: true }).last()).not.toHaveText('');
  await expect(page.locator('.thinking')).toHaveCount(0);
  await page.getByRole('link', { name: 'Your twin' }).click();
  const remembered = page.getByRole('region', { name: 'Remembered from your chats' }).filter({ visible: true });
  await expect(remembered).toContainText('Rachel Kim approves anything over an amount, so loop her in.');
  await remembered.getByRole('button', { name: /Delete memory/ }).click();
  await expect(remembered).toContainText('Nothing yet.');

  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.locator('[data-task="in-lark"]')).toHaveCount(0);
});

test('Halyard from +: an edit is a skill gap, the missing log is context, a flag goes to tonight', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'New chat' }).click();
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await btn(page, 'Attach, run a workflow or add a skill').click();
  await btn(page, /Halyard_Invoice/).click();
  await btn(page, 'Send').click();
  await expect(page.getByText('Mentioned on the invoice but not attached')).toBeVisible();
  await expect(page.getByText('Billed entity from your twin: Ashby Lane Capital US LLC')).toBeVisible(); // learned on Monday
  await page.getByRole('button', { name: 'Check the invoice' }).click();
  const review = page.locator('.review');
  await expect(review.locator('.couldnt')).toBeVisible();
  await review.locator('[data-check="rate"] .st').click();
  await page.locator('.menu').getByRole('button', { name: 'Red' }).click();
  await expect(review.locator('[data-check="rate"] .edited')).toBeVisible();
  await review.locator('[data-check="bank"] .flagbtn').click();
  await page.locator('.menu').getByRole('button', { name: 'Should have escalated' }).click();
  await expect(review.locator('[data-check="bank"] .flagbtn.on')).toBeVisible();
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  const wrap = page.locator('.wrapcard');
  await expect(wrap.locator('.k')).toHaveText(['Skill gap', 'Missing context', 'For tonight\u2019s run']);
  await wrap.getByRole('button', { name: 'Always ask for timesheets first' }).click();
  await expect(wrap.getByText(/Saved to your twin/)).toBeVisible();
  // Update the skill: the rule is replayed against accepted answers, applied as v1.4, and can be undone.
  await wrap.getByRole('button', { name: 'Update the skill' }).click();
  const offer = page.locator('.offer');
  await expect(offer).toContainText(/still right\. Applied as v1\.4\./, { timeout: 15000 });
  await expect(offer).toContainText('After-hours or overtime');
  await page.getByRole('link', { name: 'See what it learned' }).click();
  await expect(page.locator('.pagehead .skillchip')).toHaveText('v1.4');
  await expect(page.locator('.tli').first()).toContainText('Sarah\u2019s correction in chat');
  await page.goBack();
  await offer.getByRole('button', { name: 'Undo' }).click();
  await expect(offer).toContainText('Undone. Check a vendor invoice is back to v1.3.');
  await page.getByRole('button', { name: 'Email the vendor' }).click();
  await expect(page.locator('.formcard', { hasText: 'Hi Tom' })).toBeVisible();
});

test('@ runs a workflow and a single skill answers with a next step', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'New chat' }).click();
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.locator('#composer-input').filter({ visible: true }).fill('@statem');
  await page.keyboard.press('Enter');
  await expect(page.locator('.composer .wfchip', { hasText: 'Vendor statements' }).filter({ visible: true })).toBeVisible();
  await btn(page, 'Send').click();
  await expect(page.getByText('Northwind Data statement, November')).toBeVisible();
  await page.getByRole('button', { name: 'Next: Email the vendor' }).click();
  await expect(page.getByText('Draft email to Northwind Data')).toBeVisible();
  await page.getByRole('button', { name: 'Accept' }).last().click();
  await expect(page.locator('.pill', { hasText: 'Accepted' }).last()).toBeVisible();
  await reset(page);
});

test('Core AI picks: Alex features a skill for Operations and it shows on Sarah\u2019s and Mike\u2019s Home', async ({ page }) => {
  await signIn(page);
  const featured = page.getByRole('region', { name: 'Featured for Operations' });
  await expect(featured.getByText('Match a vendor statement')).toBeVisible();
  await expect(featured.getByRole('button', { name: 'Try it now' })).toBeVisible();
  await btn(page, /Alex/).click();
  await expect(page.getByRole('heading', { name: 'Good morning, Alex' })).toBeVisible();
  await expect(page.getByRole('region', { name: /Featured for/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Feature it for Operations' }).click();
  await expect(page.getByRole('tab', { name: 'People and opportunities' })).toHaveAttribute('aria-selected', 'true');
  await page.locator('#feed-Operations').selectOption({ label: 'Summarize meeting notes' });
  await expect(page.getByRole('region', { name: 'Core AI picks' }).getByText('Saved')).toBeVisible();
  await page.goto('/');
  await btn(page, /Mike/).click();
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
  await expect(featured.getByText('Summarize meeting notes')).toBeVisible();
  await featured.getByRole('link', { name: 'See the skill' }).click();
  await expect(page.getByRole('heading', { name: 'Summarize meeting notes' })).toBeVisible();
  await page.goto('/adoption?tab=people');
  await page.locator('#feed-Operations').selectOption({ label: 'Nothing featured' });
  await expect(page.getByRole('region', { name: 'Core AI picks' }).getByText('Saved')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
  await expect(page.getByRole('region', { name: /Featured for/ })).toHaveCount(0);
  await reset(page);
  await expect(page.getByRole('region', { name: 'Featured for Operations' }).getByText('Match a vendor statement')).toBeVisible();
});

test('Overnight: Monday to Wednesday, the fix is suggested, accepted, and Halyard goes to Treasury', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await reset(page);
  // Monday
  await page.locator('[data-task="in-lark"] button').click();
  await btn(page, 'Check the invoice').click();
  await page.locator('.review').filter({ visible: true }).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Nothing needed changing. Saved as a keeper.')).toBeVisible();
  await btn(page, 'Run overnight').click();
  const night = page.getByRole('dialog', { name: 'Overnight run' });
  await expect(night.getByRole('heading', { name: 'Monday night' })).toBeVisible();
  await night.getByRole('button', { name: 'Start Tuesday' }).click({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: /Morning, Sarah/ })).toBeVisible();
  await expect(page.getByText('Your Brightline check is now a keeper.')).toBeVisible();
  // Tuesday
  await page.locator('[data-task="in-corv"] button').filter({ visible: true }).click();
  await btn(page, 'Check the invoice').click();
  await expect(page.getByRole('heading', { name: 'Halyard Facilities invoice', level: 2 })).toBeVisible();
  const review = page.locator('.review').filter({ visible: true });
  await review.locator('[data-check="rate"] .st').click();
  await page.locator('.menu').filter({ visible: true }).getByRole('button', { name: 'Red' }).click();
  await expect(review.locator('[data-check="rate"] .edited')).toBeVisible();
  await review.locator('[data-check="bank"] .flagbtn').click();
  await page.locator('.menu').filter({ visible: true }).getByRole('button', { name: 'Should have escalated' }).click();
  await expect(review.locator('[data-check="bank"] .flagbtn.on')).toBeVisible();
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  await page.locator('.wrapcard').filter({ visible: true }).getByRole('button', { name: 'Just this once' }).click();
  await expect(page.getByText('Kept for this answer only.')).toBeVisible();
  await btn(page, 'Run overnight').click();
  await expect(night.getByText('Removed names and numbers')).toBeVisible({ timeout: 15000 });
  await night.getByRole('button', { name: 'Start Wednesday' }).click({ timeout: 15000 });
  // Wednesday
  const fix = page.locator('.ritem', { hasText: 'Two fixes for Check a vendor invoice' });
  await expect(fix).toContainText('Updates skill: Check a vendor invoice, to v1.5');
  await fix.getByRole('button', { name: 'Accept' }).click();
  await expect(fix).toContainText('Applied as v1.5. The Halyard invoice was re-run and the bank change went to Treasury.');
  await fix.getByRole('link', { name: 'See it' }).click();
  await expect(page.locator('.esccard').filter({ visible: true })).toContainText('Routed to Treasury');
  await expect(page.getByText('Re-run with Check a vendor invoice v1.5, after you accepted the fix.')).toBeVisible();
  // The twin's Activity tab shows the week's real runs and nights.
  await page.goto('/twin');
  await page.getByRole('tab', { name: 'Activity' }).click();
  const activity = page.locator('.lrow');
  await expect(activity.filter({ hasText: 'Ran Vendor invoices on Halyard Facilities invoice, re-run' })).toContainText('Wed');
  await expect(activity.filter({ hasText: 'Tue' }).filter({ hasText: 'Ran Vendor invoices on Halyard Facilities invoice' })).toHaveCount(1);
  await expect(activity.filter({ hasText: 'Ran Vendor invoices on Brightline Consulting invoice' })).toContainText('Mon');
  await expect(activity.filter({ hasText: /Overnight run: \d suggestions? for you/ }).first()).toBeVisible();
  await expect(activity.filter({ hasText: 'Opened a ticket for Treasury' })).toBeVisible();
  await reset(page);
});

test('Onboarding, then Wednesday: fork the credit note skill, edit steps, create a workflow and a skill, auto-run into Thursday', async ({ page }) => {
  test.setTimeout(150_000);
  await signIn(page);
  await reset(page);
  // Onboarding from the Home card.
  await page.getByRole('link', { name: 'Set up my workflows' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome to Tend, Sarah' })).toBeVisible();
  // Icons stay icon-sized (an unsized SVG once filled the whole Connect card).
  const biggestIcon = () => page.locator('main svg, .scrollarea svg').evaluateAll((els) => Math.max(0, ...els.map((e) => e.getBoundingClientRect().width)));
  expect(await biggestIcon()).toBeLessThanOrEqual(32);
  await page.getByRole('button', { name: 'Look through my last 30 days' }).click();
  await expect(page.getByRole('heading', { name: 'Here\u2019s the work you do' })).toBeVisible({ timeout: 10000 });
  expect(await biggestIcon()).toBeLessThanOrEqual(32);
  await page.getByLabel('Add work Tend missed').fill('Vendor bank detail changes');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'That\u2019s my work' }).click();
  await page.getByRole('button', { name: 'Set up my workflows' }).click();
  await page.getByRole('button', { name: 'Go to Home' }).click();
  await expect(page.getByRole('heading', { name: /Good morning, Sarah/ })).toBeVisible();
  await expect(page.getByText('Set up Tend for your work')).toHaveCount(0);

  // Move to Wednesday.
  const night = page.getByRole('dialog', { name: 'Overnight run' });
  for (const next of ['Tuesday', 'Wednesday']) {
    await btn(page, 'Run overnight').click();
    await night.getByRole('button', { name: `Start ${next}` }).click({ timeout: 15000 });
  }
  // The credit note: wrong skill, fork it, check it with the new skill.
  await page.locator('[data-task="in-lic"] button').filter({ visible: true }).click();
  await expect(page.getByText('This is a credit note, not an invoice.')).toBeVisible();
  await btn(page, 'Fork Check a vendor invoice into a credit-note skill').click();
  await expect(page.getByText('Check a credit note v1.1 is now step 1 of your Credit notes workflow.')).toBeVisible();
  await btn(page, 'Check the credit note with it').click();
  const review = page.locator('.review').filter({ visible: true });
  await expect(review.locator('.rhead')).toContainText('Check a credit note v1.1');
  await expect(review.locator('.count')).toHaveText('6 fine, 1 Amber, 0 Red');
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Check a credit note needs 3 keepers before it counts as checked.')).toBeVisible();

  // Auto-run on Wednesday, Ready for you on Thursday.
  await page.getByRole('link', { name: 'Home' }).click();
  await btn(page, 'Turn on auto-run').click();
  await expect(page.getByText('Auto-run is on. New invoices are checked as they arrive.')).toBeVisible();
  await btn(page, 'Run overnight').click();
  await night.getByRole('button', { name: 'Start Thursday' }).click({ timeout: 15000 });
  await expect(page.getByText('Auto-run checked 2 new invoices overnight.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ready for you' })).toBeVisible();

  // Edit the invoice workflow's steps.
  await page.goto('/workflows/nda');
  await page.getByRole('link', { name: 'Edit steps' }).click();
  await page.getByRole('button', { name: 'Add a step here' }).nth(3).click();
  await page.getByLabel('Step name').fill('Tell Rachel about invoices over $50,000');
  await page.getByRole('radio', { name: /Tend, automatically/ }).click();
  await page.getByLabel('Only when (optional)').fill('Only when the amount is over $50,000');
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.getByRole('button', { name: 'Save steps' }).click();
  await expect(page.locator('[data-step="4"] .fname')).toHaveText('Tell Rachel about invoices over $50,000');

  // Create a workflow from a suggestion, and a skill from a description.
  await page.goto('/workflows/new?from=vsetup');
  await expect(page.getByRole('heading', { name: 'Set up a suggested workflow' })).toBeVisible();
  await page.getByRole('button', { name: 'Create workflow' }).click();
  await expect(page.getByRole('heading', { name: 'Vendor setup and bank changes', level: 1 })).toBeVisible();
  await page.goto('/skills/new');
  await page.getByRole('button', { name: 'Describe' }).click();
  await page.getByLabel('Name').fill('Check a W-9');
  await page.getByLabel('What it should do').fill('Check a W-9 is signed and dated this year');
  await page.getByRole('button', { name: 'Draft the skill' }).click();
  await expect(page.getByRole('heading', { name: 'Check a W-9', level: 1 })).toBeVisible();
  await expect(page.getByText('New, not yet checked')).toBeVisible();
  await reset(page);
});

test('The demo reset link puts the story back to Monday, after signing in if needed', async ({ page }) => {
  await signIn(page);
  await page.locator('[data-task="in-lark"] button').click();
  await expect(page).toHaveURL(/\/chat\/c/);
  await expect(page.locator('.recent', { hasText: 'Brightline Consulting invoice' })).toBeVisible();
  await page.context().clearCookies();
  await page.goto('/reset');
  await expect(page).toHaveURL(/\/login\?next=%2Freset/);
  await page.getByLabel(/password/i).fill('demo-pass');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' })).toBeVisible();
  await expect(page.locator('.side').getByText('No chats yet')).toBeVisible();
  await page.goto('/reset?as=mike');
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
  await reset(page);
});
