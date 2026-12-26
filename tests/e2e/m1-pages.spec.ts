import { test, expect, type Page } from '@playwright/test';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe('Home', () => {
  test('Sarah sees full task rows and This week with AI', async ({ page }) => {
    await login(page);
    const row = page.locator('[data-task="in-lark"]');
    await expect(row.getByText('Outlook, AP inbox')).toBeVisible();
    await expect(row.getByText('Check a vendor invoice')).toBeVisible();
    await expect(row.getByText('A first check against the contract and PO takes about a minute.')).toBeVisible();
    await expect(page.getByPlaceholder('Ask anything, or type @ to run a workflow')).toBeVisible();
    const week = page.getByRole('region', { name: 'This week with AI' });
    await expect(week.getByText('2.9 h')).toBeVisible();
    await expect(week.getByText('14 of 37')).toBeVisible();
    await expect(week.getByText('You’re ahead of 5 of 13 this week.')).toBeVisible();
    await expect(week.getByRole('cell', { name: 'Vendor invoices' })).toBeVisible();
    await expect(page.getByText('From setting up your workflows. Nothing changes until you accept.')).toBeVisible();
  });

  test('Mike sees his numbers, Alex sees auto-run across Operations', async ({ page }) => {
    await login(page);
    await page.getByRole('button', { name: /Mike/ }).click();
    await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'This week with AI' }).getByText('4.8 h')).toBeVisible();
    await page.getByRole('button', { name: /Alex/ }).click();
    await expect(page.getByRole('heading', { name: 'Good morning, Alex' })).toBeVisible();
    await expect(page.getByText('Auto-run across Operations')).toBeVisible();
    await expect(page.getByText('9 of 14')).toBeVisible();
    await expect(page.getByRole('region', { name: 'This week with AI' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Fork a skill' })).toHaveAttribute('href', '/skills/new?fork=nda');
  });
});

test.describe('Workflows', () => {
  test('Sarah sees workflow cards with health and the step chain', async ({ page }) => {
    await login(page);
    await page.goto('/workflows');
    const inv = page.locator('[data-workflow="nda"]');
    await expect(inv.getByRole('link', { name: 'Vendor invoices', exact: true })).toBeVisible();
    await expect(inv.getByText('Running well')).toBeVisible();
    await expect(inv.getByText('14 of 25 done with Tend this week')).toBeVisible();
    await expect(inv.getByText('Check a vendor invoice. Used 2 times this week')).toBeVisible();
    await expect(page.locator('[data-workflow="lic"]').getByText('No runs yet')).toBeVisible();
    await expect(page.locator('[data-workflow="lic"]').getByText('Create or fork a skill')).toBeVisible();
    await inv.getByRole('link', { name: 'Open Vendor invoices' }).click();
    await expect(page.getByRole('heading', { name: 'Vendor invoices' })).toBeVisible();
  });

  test('suggested workflow can be dismissed', async ({ page }) => {
    await login(page);
    await page.goto('/workflows');
    const box = page.getByText('Work Tend spotted that isn’t set up yet');
    await expect(box).toBeVisible();
    await expect(page.getByText('Vendor setup and bank changes')).toBeVisible();
    await page.getByRole('button', { name: 'Not mine' }).click();
    await expect(box).toHaveCount(0);
  });

  test('skills library searches and filters; suggested skills list recommendations', async ({ page }) => {
    await login(page);
    await page.goto('/workflows');
    await page.getByRole('tab', { name: 'Skills library (15)' }).click();
    await expect(page.locator('[data-skill]')).toHaveCount(15);
    await page.getByLabel('Search skills').fill('vendor');
    await expect(page.locator('[data-skill="nda"]')).toBeVisible();
    await expect(page.locator('[data-skill="policy"]')).toHaveCount(0);
    await page.getByLabel('Search skills').fill('');
    await page.getByLabel('Team', { exact: true }).selectOption('HR');
    await expect(page.locator('[data-skill]')).toHaveCount(1);
    await page.getByRole('tab', { name: 'Suggested skills' }).click();
    await expect(page.getByText('Recommended for you')).toBeVisible();
    await expect(page.getByText('Match a vendor statement')).toBeVisible();
    await expect(page.getByText('Check a credit note')).toBeVisible();
  });

  test('Mike sees his skills first', async ({ page }) => {
    await login(page);
    await page.getByRole('button', { name: /Mike/ }).click();
    await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
    await page.goto('/workflows');
    await expect(page.getByRole('tab', { name: 'My skills (4)' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-skill="markup"]')).toBeVisible();
    await expect(page.locator('[data-skill]')).toHaveCount(4);
  });
});

test.describe('Workflow page', () => {
  test('shows health, how it works, needs attention, runs, preferences and rules', async ({ page }) => {
    await login(page);
    await page.goto('/workflows/nda');
    await expect(page.getByRole('heading', { name: 'Vendor invoices', level: 1 })).toBeVisible();
    await expect(page.getByText('14 of 25')).toBeVisible();
    await expect(page.getByText('typical, was 24 min')).toBeVisible();
    const flow = page.getByRole('region', { name: 'How it works' });
    await expect(flow.locator('[data-step]')).toHaveCount(5);
    await expect(flow.getByText('Only when something is Amber or Red')).toBeVisible();
    await expect(flow.getByText('Waits for your OK')).toBeVisible();
    await expect(flow.getByText('Coupa record. Required, asks you (no Coupa)')).toBeVisible();
    await expect(flow.getByRole('link', { name: /Check a vendor invoice v1\.3/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Needs attention' }).getByText('Wrong rule')).toBeVisible();
    const runs = page.getByRole('region', { name: 'Recent runs' });
    await runs.getByRole('button', { name: /Kestrel invoice/ }).click();
    await expect(runs.getByText('You changed 1 finding')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Rules' }).getByText('Invoices over $50,000 go to Rachel Kim')).toBeVisible();
  });

  test('adds and deletes a preference', async ({ page }) => {
    await login(page);
    await page.goto('/workflows/payq');
    const prefs = page.getByRole('region', { name: 'How you like it done' });
    await prefs.getByLabel('Add a preference').fill('Mention the bank reference');
    await prefs.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(prefs.getByText('Mention the bank reference')).toBeVisible();
    await prefs.getByRole('button', { name: 'Delete “Mention the bank reference”' }).click();
    await expect(prefs.getByText('Mention the bank reference')).toHaveCount(0);
  });
});

test.describe('Skill page', () => {
  test('shows the summary, what it learned and the tabs', async ({ page }) => {
    await login(page);
    await page.goto('/workflows/nda');
    await page.getByRole('link', { name: /Check a vendor invoice v1\.3/ }).click();
    await expect(page.getByRole('heading', { name: 'Check a vendor invoice', level: 1 })).toBeVisible();
    await expect(page.getByText('Payroll, taxes, or invoices already paid')).toBeVisible();
    await expect(page.getByRole('region', { name: 'What it learned' }).getByText('Added the duplicate-invoice check')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your preferences for this skill' }).getByText('Show held lines first')).toBeVisible();
    await page.getByRole('tab', { name: 'Instructions' }).click();
    await expect(page.getByLabel('SKILL.md')).toHaveValue(/name: /);
    await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('tab', { name: 'Examples' }).click();
    await expect(page.getByText('Invoice KS-1022 from Kestrel Analytics (golden 07)')).toBeVisible();
    await expect(page.getByText('Pinned', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'All skills' }).click();
    await expect(page.getByRole('tab', { name: 'Skills library (15)' })).toHaveAttribute('aria-selected', 'true');
  });
});
