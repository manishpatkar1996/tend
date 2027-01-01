import { test, expect, type Page } from './fixtures';

async function loginAs(page: Page, who: 'Sarah' | 'Mike' | 'Alex') {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page).toHaveURL(/\/$/);
  if (who === 'Mike') { await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]); await page.goto('/'); }
  else if (who !== 'Sarah') await page.getByRole('button', { name: new RegExp(who) }).click();
  await expect(page.getByRole('heading', { name: `Good morning, ${who}` })).toBeVisible();
}

test('Sarah: Home, Workflows, a workflow, a skill and her twin', async ({ page }) => {
  await loginAs(page, 'Sarah');
  await expect(page.getByText('Northbridge Custody: Fund A cash statement')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your progress' })).toBeVisible();
  await page.goto('/workflows');
  await expect(page.getByRole('tab', { name: 'My workflows (6)' })).toBeVisible();
  await page.goto('/workflows/stmt');
  await expect(page.getByRole('heading', { name: 'Position breaks', level: 1 })).toBeVisible();
  await page.goto('/skills/reply');
  await expect(page.getByRole('heading', { name: 'Draft a custodian query', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Access' }).click();
  await expect(page.getByRole('heading', { name: 'Access' })).toBeVisible();
  await expect(page.locator('[data-connection="outlook"]')).toContainText('Used by Daily cash breaks');
  await expect(page.getByRole('switch', { name: 'Fund ledger' })).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('switch', { name: 'Outlook' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('tab', { name: 'Permissions' }).click();
  await expect(page.locator('[data-stage="lic"]')).toContainText('Draft');
  await expect(page.locator('[data-stage="nda"]')).toContainText('With you');
  await page.getByRole('tab', { name: 'What Tend knows' }).click();
  await expect(page.getByRole('region', { name: 'About you and your work' }).getByText('Reports to Rachel Kim, Head of Operations')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Right now' }).getByText('Priya is out until 5 January; her position breaks come to you')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Preferences in your workflows' }).getByText('Daily cash breaks')).toBeVisible();
  await page.getByRole('tab', { name: 'Activity' }).click();
  await expect(page.getByText('Read Priya’s question in Teams')).toBeVisible();
});

test('Mike: his skills, his twin, and giving it access to the fund ledger', async ({ page }) => {
  await loginAs(page, 'Mike');
  await expect(page.getByText('Northbridge Custody: Fund C cash statement')).toBeVisible();
  await page.goto('/workflows');
  await expect(page.getByRole('tab', { name: 'My skills (4)' })).toBeVisible();
  await page.goto('/twin');
  await expect(page.getByRole('heading', { name: 'Access' })).toBeVisible();
  await page.getByRole('tab', { name: 'What Tend knows' }).click();
  await expect(page.getByRole('region', { name: 'Preferences in your workflows' }).locator('a')).toHaveCount(2);
  await page.goto('/workflows/nda');
  await expect(page.getByText('Ledger record. Required, asks you (ledger not connected)')).toBeVisible();
  await page.goto('/access');
  await page.getByRole('switch', { name: 'Fund ledger' }).click();
  await expect(page.getByRole('switch', { name: 'Fund ledger' })).toHaveAttribute('aria-checked', 'true');
  await page.goto('/workflows/nda');
  await expect(page.getByText('Ledger record. Required')).toBeVisible();
  await expect(page.getByText('asks you (ledger not connected)')).toHaveCount(0);
});

// Not mine takes the item off Today and says only that (it isn't passed to anyone). Mike's item, put back with Undo.
test('Mike: Not mine says what it did, and Undo puts the item back', async ({ page }) => {
  await loginAs(page, 'Mike');
  await page.waitForLoadState('networkidle');
  const row = page.locator('[data-task="m-mk"]').filter({ visible: true });
  await row.locator('.qopen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Not mine' }).click();
  const note = page.locator('.setaside');
  await expect(note).toHaveText('Marked \u201cNorthbridge position file for Fund C\u201d as not yours and took it off Today. Undo');
  await expect(row).toHaveCount(0);
  await note.getByRole('button', { name: 'Undo' }).click();
  await expect(row.locator('.state')).toHaveText('Needs you');
});

test('Alex: Home insights and the Adoption dashboard', async ({ page }) => {
  await loginAs(page, 'Alex');
  await expect(page.getByText('Corporate action breaks: 6 asks, no skill')).toBeVisible();
  await page.getByRole('link', { name: 'Adoption' }).click();
  await expect(page.getByRole('heading', { name: 'Adoption', exact: true })).toBeVisible();
  await expect(page.getByText('41 of 63')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Outcomes' }).getByText('Statement in to breaks cleared')).toBeVisible();
  await page.getByRole('tab', { name: 'Funnel' }).click();
  await expect(page.getByText('Few statements for three people')).toBeVisible();
  await page.getByRole('button', { name: 'Review aged breaks' }).click();
  await expect(page.getByText('Missing custodian statement')).toBeVisible();
  await page.getByRole('tab', { name: 'Quality and learning' }).click();
  await expect(page.getByRole('region', { name: 'What the skills learned' }).getByText('Groups breaks by custodian')).toBeVisible();
  await page.getByRole('tab', { name: 'People and opportunities' }).click();
  await expect(page.getByText('Created Match position breaks; used by 6 people')).toBeVisible();
  await page.goto('/');
  await page.getByRole('link', { name: 'See why' }).click();
  await expect(page.getByRole('tab', { name: 'People and opportunities' })).toHaveAttribute('aria-selected', 'true');
});
