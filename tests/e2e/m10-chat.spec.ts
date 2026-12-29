import { test, expect, type Page } from '@playwright/test';

// Chat as Mike (page tests keep off Sarah's story): the answer streams in, then carries Copy and follow-up questions.
async function asMike(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
}

test('a reply streams in, then offers Copy and follow-up questions that send', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await page.locator('#composer-input').filter({ visible: true }).fill('what can you help me with?');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/chat\/c/);
  await expect(page.locator('.u').filter({ hasText: 'what can you help me with?' })).toBeVisible();
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('workflow', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0);
  await expect(reply.getByRole('button', { name: 'Copy reply' })).toBeVisible();
  const sugg = reply.getByRole('group', { name: 'Suggested questions' });
  const first = sugg.getByRole('button').first();
  const q = (await first.textContent()) ?? '';
  await first.click();
  await expect(page.locator('.u').filter({ hasText: q })).toBeVisible();
  await expect(page.locator('.a.reply')).toHaveCount(2, { timeout: 15000 });
});

test('a question about the review cites its lines, each line opens, and the question isn’t suggested again', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toHaveText('9 matched, 2 explained, 1 open');
  await page.locator('#composer-input').filter({ visible: true }).fill('Why is anything marked open?');
  await page.keyboard.press('Enter');
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('Wires (line 8): No expected receipt in the ledger', { timeout: 15000 });
  await reply.getByRole('button', { name: 'line 8' }).click();
  await expect(page.locator('.docpanel .clause.hl')).toContainText('$18,400.00');
  await page.getByRole('button', { name: 'Close document' }).click();
  const sugg = reply.getByRole('group', { name: 'Suggested questions' });
  await expect(sugg.getByRole('button')).toHaveText(['What still needs my decision?', 'Summarise where this stands']);
  await sugg.getByRole('button', { name: 'What still needs my decision?' }).click();
  const decide = page.locator('.a.reply').last();
  await expect(decide).toContainText('Check these 3 lines, then Accept', { timeout: 15000 });
  // Each cited line is its own link.
  await expect(decide.getByRole('button', { name: /^line \d+$/ })).toHaveCount(3);
  await expect(decide.getByRole('group', { name: 'Suggested questions' }).getByRole('button')).toHaveText(['Summarise where this stands']);
});
