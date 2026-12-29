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
