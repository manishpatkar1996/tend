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
