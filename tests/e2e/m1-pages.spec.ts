import { test, expect, type Page } from './fixtures';
import AxeBuilder from '@axe-core/playwright';

/** Mike isn't in the switcher; tests still view as him (his data keeps Sarah's story untouched). */
async function viewAsMike(page: Page) {
  await page.context().addCookies([{ name: 'tend_persona', value: 'mike', url: new URL(page.url()).origin }]);
  await page.goto('/');
}

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Password').fill('demo-pass');
  await page.getByRole('button', { name: 'Enter' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe('Home', () => {
  test('Sarah sees Today, her progress, the next lesson and her work', async ({ page }) => {
    await login(page);
    const row = page.locator('[data-task="in-lark"]');
    await expect(row.getByText('Outlook, Custodian statements')).toBeVisible();
    await expect(row.getByText('Match and explain cash breaks')).toBeVisible();
    await expect(row.getByText('A first match against the ledger takes about a minute.')).toBeVisible();
    await expect(page.getByPlaceholder('Ask anything, or type @ to run a workflow')).toBeVisible();
    await expect(row.getByText('Needs you')).toBeVisible();
    const prog = page.getByRole('region', { name: 'Your progress' });
    await expect(prog.getByText('14 min').first()).toBeVisible();
    await expect(prog.getByText('3 of 6')).toBeVisible();
    await expect(prog.getByText('Getting started')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Next lesson' }).getByText('Open a line’s sources before you accept')).toBeVisible();
    const cloud = page.getByRole('region', { name: 'Your work' });
    await expect(cloud.locator('[data-work]')).toHaveCount(7);
    await cloud.getByRole('link', { name: /^Position breaks/ }).focus();
    await expect(cloud.getByText(/Priya’s Match position breaks skill fits this/)).toBeVisible();
    await expect(page.getByText('From setting up your workflows. Nothing changes until you accept.')).toBeVisible();
    // Other views of the same work.
    await cloud.getByRole('tab', { name: 'Lanes' }).click();
    await expect(cloud.getByText('Now and then')).toBeVisible();
    await cloud.getByRole('tab', { name: 'Week' }).click();
    await expect(cloud.getByRole('columnheader', { name: 'Fri' })).toBeVisible();
    // Today: J moves to the first item, Enter opens it in a side sheet, Escape closes it.
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('j');
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('What Tend will do')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Not mine' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  });

  test('a waiting item offers a Chase note to copy; Tend never sends it', async ({ page }) => {
    await login(page);
    const row = page.locator('[data-task="w-orb"]');
    await row.getByRole('button', { name: 'Chase' }).click();
    await expect(row.getByText('Hi Rachel, checking in on')).toBeVisible();
    await expect(row.getByText('Tend doesn\u2019t send it.')).toBeVisible();
    await row.getByRole('button', { name: 'Copy' }).click();
    await expect(row.getByRole('button', { name: 'Copied' })).toBeVisible();
  });

  test('Mike sees his numbers, Alex sees what runs on its own across Operations', async ({ page }) => {
    await login(page);
    await viewAsMike(page);
    await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your progress' }).getByText('31 min').first()).toBeVisible();
    await page.getByRole('button', { name: /Alex/ }).click();
    await expect(page.getByRole('heading', { name: 'Good morning, Alex' })).toBeVisible();
    await expect(page.getByText('Running on its own across Operations')).toBeVisible();
    await expect(page.getByText('9 of 14')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your progress' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Fork a skill' })).toHaveAttribute('href', '/skills/new?fork=nda');
  });
});

test.describe('Workflows', () => {
  test('Sarah sees her workflows as a simple list with skill, coverage and health', async ({ page }) => {
    await login(page);
    await page.goto('/workflows');
    const inv = page.locator('[data-workflow="nda"]');
    await expect(inv.getByRole('link', { name: 'Daily cash breaks', exact: true })).toBeVisible();
    await expect(inv.getByText('Running well')).toBeVisible();
    await expect(inv.getByText('6 of 10 this week')).toBeVisible();
    await expect(inv.getByText('Match and explain cash breaks')).toBeVisible();
    await expect(inv.getByText('5 steps')).toBeVisible();
    await expect(page.locator('[data-workflow="lic"]').getByText('No runs yet')).toBeVisible();
    await expect(page.locator('[data-workflow="lic"]').getByText('1 step has no skill')).toBeVisible();
    await inv.getByRole('link', { name: 'Daily cash breaks', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Daily cash breaks' })).toBeVisible();
    await expect(page).toHaveURL(/\/workflows\/daily-cash-breaks$/);
    // Lantern on the workflow page: the header button opens it, Escape closes it.
    await page.locator('.wfdhead .lanbtn').click();
    const lan = page.getByRole('complementary', { name: 'Lantern' });
    await expect(lan.getByText('What happened')).toBeVisible();
    await expect(lan.getByRole('link', { name: 'Ask Tend about this workflow' })).toHaveAttribute('href', '/chat?workflow=nda');
    await page.keyboard.press('Escape');
    await expect(lan).toHaveCount(0);
    // A Lantern link to another tab on the same page switches to it; a tab picked by hand stays in the address.
    const selected = page.getByRole('tab', { selected: true }).filter({ visible: true });
    await page.locator('.wfdhead .lanbtn').click();
    await lan.getByRole('link', { name: 'See the runs' }).click();
    await expect(page).toHaveURL(/tab=runs/);
    await expect(selected).toHaveText(/^Runs/);
    await page.getByRole('tab', { name: 'Overview' }).click();
    await expect(page).toHaveURL(/\/workflows\/daily-cash-breaks$/);
    await page.locator('.wfdhead .lanbtn').click();
    await lan.getByRole('link', { name: 'See the runs' }).click();
    await expect(selected).toHaveText(/^Runs/);
    await page.getByRole('tab', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/tab=settings/);
    await page.reload();
    await expect(selected).toHaveText('Settings');
  });

  test('suggested workflow can be dismissed', async ({ page }) => {
    await login(page);
    await page.goto('/workflows');
    const box = page.getByRole('region', { name: 'Work Tend spotted that isn’t set up yet' });
    await expect(box).toBeVisible();
    await expect(page.getByText('Settlement instruction changes')).toBeVisible();
    await page.getByRole('button', { name: 'Not mine' }).click();
    await expect(box).toHaveCount(0);
  });

  test('skills library searches and filters; suggested skills list recommendations', async ({ page }) => {
    await login(page);
    await page.goto('/workflows');
    await page.getByRole('tab', { name: 'Skills library (15)' }).click();
    await expect(page.locator('[data-skill]')).toHaveCount(15);
    await page.getByLabel('Search skills').fill('cash');
    await expect(page.locator('[data-skill="nda"]')).toBeVisible();
    await expect(page.locator('[data-skill="policy"]')).toHaveCount(0);
    await page.getByLabel('Search skills').fill('');
    await page.getByLabel('Team', { exact: true }).selectOption('HR');
    await expect(page.locator('[data-skill]')).toHaveCount(1);
    await page.getByRole('tab', { name: 'Suggested skills' }).click();
    await expect(page.getByText('Recommended for you')).toBeVisible();
    await expect(page.getByText('Match position breaks')).toBeVisible();
    await expect(page.getByText('Match corporate action breaks')).toBeVisible();
  });

  test('Mike sees his skills first', async ({ page }) => {
    await login(page);
    await viewAsMike(page);
    await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
    await page.goto('/workflows');
    await expect(page.getByRole('tab', { name: 'My skills (4)' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-skill="markup"]')).toBeVisible();
    await expect(page.locator('[data-skill]')).toHaveCount(4);
  });
});

test.describe('Starting from a Run or Try button', () => {
  test('Run from a workflow puts today\u2019s item for it first; Try works for a skill not yet in her skills', async ({ page }) => {
    await login(page);
    await page.goto('/chat?workflow=nda');
    await expect(page.getByRole('status').filter({ hasText: 'Run Daily cash breaks on today\u2019s item below' })).toBeVisible();
    await expect(page.locator('.ecrow.hl').first()).toContainText('Northbridge Custody: Fund A cash statement');
    await page.goto('/chat?skill=cashbreak');
    await expect(page.locator('.chipsel, .selchip, [class*="chip"]').filter({ hasText: 'Review aged breaks' }).first()).toBeVisible();
  });
});

test.describe('Adoption', () => {
  test('charts with tables, live Lantern numbers, and how each number is measured', async ({ page }) => {
    await login(page);
    await page.goto('/adoption');
    const ladder = page.getByRole('region', { name: 'The adoption ladder' });
    await expect(ladder.getByText('Operations')).toBeVisible();
    await ladder.getByRole('button', { name: 'Show as table' }).click();
    await expect(ladder.getByRole('cell', { name: 'Trusted to run' }).or(ladder.getByRole('columnheader', { name: 'Trusted to run' }))).toBeVisible();
    await page.getByRole('tab', { name: 'Lantern' }).click();
    await expect(page.locator('.kpil', { hasText: 'Got the run through' })).toBeVisible();
    await page.getByRole('tab', { name: 'How we measure' }).click();
    await page.getByText('Coverage', { exact: true }).click();
    await expect(page.getByText('Goodhart: people run the skill to tick the box')).toBeVisible();
  });
});

test.describe('Workflow page', () => {
  test('shows health, how it works, needs attention, runs, preferences and rules', async ({ page }) => {
    await login(page);
    await page.goto('/workflows/nda');
    await expect(page.getByRole('heading', { name: 'Daily cash breaks', level: 1 })).toBeVisible();
    await expect(page.getByText('6 of 10')).toBeVisible();
    await expect(page.getByText('typical, was 45 min')).toBeVisible();
    const flow = page.getByRole('region', { name: 'How it works' });
    await expect(flow.locator('[data-step]')).toHaveCount(5);
    await expect(flow.getByText('Only when a break is open or needs confirming')).toBeVisible();
    await expect(flow.getByText('Waits for your OK')).toBeVisible();
    await expect(flow.getByText('Ledger record. Required, asks you (ledger not connected)')).toBeVisible();
    await expect(flow.getByRole('link', { name: /Match and explain cash breaks v1\.3/ })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Needs attention' }).getByText('Wrong rule')).toBeVisible();
    const runs = page.getByRole('region', { name: 'Recent runs' });
    await runs.getByRole('button', { name: /Halden statement, Thursday/ }).click();
    await expect(runs.getByText('You changed 1 line')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Autonomy path' })).toContainText('Review at the end');
    await page.getByRole('tab', { name: 'Settings' }).click();
    await expect(page.getByRole('region', { name: 'Rules' }).getByText('Breaks over $1M go to Rachel Kim')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Input rules' }).getByText('Every Fund A cash account is on a statement')).toBeVisible();
    await page.getByRole('tab', { name: 'Improve' }).click();
    await expect(page.getByRole('region', { name: 'History' })).toContainText('Match and explain cash breaks v1.3');
    // A workflow Tend already did this week, with no run kept yet, says it ran (as the Workflows list does), not "No runs yet".
    await page.goto('/workflows/notes');
    await expect(page.getByRole('heading', { name: 'Weekly aged-breaks review', level: 1 })).toBeVisible();
    await expect(page.locator('.hband').filter({ visible: true })).toContainText('Ran this week.');
    await expect(page.locator('.hband').filter({ visible: true })).toContainText('1 of 1');
    await expect(page.getByText('No runs yet').filter({ visible: true })).toHaveCount(0);
  });

  test('Lantern on a workflow with a step that has no skill offers the skill, not "Run it now"', async ({ page }) => {
    await login(page);
    await page.goto('/workflows/corporate-action-breaks');
    await expect(page.getByRole('heading', { name: 'Corporate action breaks', level: 1 })).toBeVisible();
    // Needs attention says what Lantern says: the step with no skill stops every run. It used to read "Nothing right now."
    const attn = page.getByRole('region', { name: 'Needs attention' }).filter({ visible: true });
    await expect(attn.locator('[data-attn="gap"] b')).toHaveText('Step 2: Match the corporate action');
    await expect(attn.locator('[data-attn="gap"] .pill')).toHaveText('No skill yet');
    await expect(attn).toContainText('A run stops at this step and asks for a skill.');
    await expect(attn).not.toContainText('Nothing right now');
    // The step itself reads as a gap too, not "Skill".
    await expect(page.locator('.flowpanel [data-step="2"] .who').filter({ visible: true })).toHaveText('No skill yet');
    await expect(attn.getByRole('link', { name: 'Fork a skill for this step' })).toHaveAttribute('href', '/skills/new?fork=nda');
    await page.locator('.wfdhead .lanbtn').filter({ visible: true }).click();
    const lan = page.getByRole('complementary', { name: 'Lantern' });
    await expect(lan).toContainText('A step has no skill yet');
    await expect(lan).toContainText('Step 2, Match the corporate action, has no skill yet, so a run would stop there and ask for one.');
    await expect(lan.getByRole('link', { name: 'Fork a skill for this step' })).toHaveAttribute('href', '/skills/new?fork=nda');
    await expect(lan.getByRole('link', { name: 'Run it now' })).toHaveCount(0);
  });

  test('Lantern on the workflow page stays in view while the page scrolls, on a wide screen and a phone', async ({ page }) => {
    await login(page);
    for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await page.goto('/workflows/daily-cash-breaks');
      await expect(page.getByRole('heading', { name: 'Daily cash breaks', level: 1 })).toBeVisible();
      await page.locator('.wfdhead .lanbtn').filter({ visible: true }).click();
      const lan = page.getByRole('complementary', { name: 'Lantern' });
      await expect(lan.getByRole('button', { name: 'Close' })).toBeVisible();
      const top = (await lan.boundingBox())!.y;
      // It used to scroll away with the page: the page's entry animation left a transform that made Lantern move with it.
      await page.locator('.scrollarea').filter({ visible: true }).evaluate((s) => { s.scrollTop = 500; });
      await expect.poll(async () => (await lan.boundingBox())!.y).toBe(top);
      await expect(lan.getByRole('link', { name: 'Ask Tend about this workflow' })).toBeInViewport({ ratio: 1 });
    }
  });

  test('a colleague who runs Sarah’s workflow reads its steps and settings but can’t change them', async ({ page }) => {
    await login(page);
    await viewAsMike(page);
    // Mike runs Daily cash breaks for Fund C. Its switches used to show and do nothing for him, and Edit steps rewrote Sarah's flow.
    await page.goto('/workflows/daily-cash-breaks?tab=settings');
    await expect(page.getByRole('heading', { name: 'Daily cash breaks', level: 1 })).toBeVisible();
    const flow = page.getByRole('region', { name: 'How it works' });
    await expect(flow.getByText('Sarah’s workflow')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit steps' })).toHaveCount(0);
    await expect(page.getByRole('note').filter({ hasText: 'Only Sarah, who owns it, can change its steps and settings.' })).toBeVisible();
    await expect(page.getByRole('switch').filter({ visible: true })).toHaveCount(0);
    const rules = page.getByRole('region', { name: 'Input rules' });
    await expect(rules.locator('[data-rule="1"]')).toContainText('Every Fund A cash account is on a statement');
    await expect(rules.locator('[data-rule="1"] .pill')).toHaveText('On');
    await expect(rules.getByLabel('Add a rule')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Prepare ahead' }).locator('.pill')).toHaveText('Off');
    await expect(page.getByRole('region', { name: 'On its own' }).locator('.pill')).toHaveText('Off');
    await expect(page.getByRole('region', { name: 'Autonomy path' }).getByRole('link', { name: 'Change it in Settings' })).toHaveCount(0);
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      const r = await new AxeBuilder({ page }).include('.wfdside').withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(r.violations.map((v) => `${theme} ${v.id}`)).toEqual([]);
    }
    // The address that opens the step editor shows the steps instead.
    await page.goto('/workflows/daily-cash-breaks?edit=1');
    await expect(flow.locator('[data-step]')).toHaveCount(5);
    await expect(page.getByRole('button', { name: 'Save steps' })).toHaveCount(0);
    // Sarah still sees her controls.
    await page.context().addCookies([{ name: 'tend_persona', value: 'sarah', url: new URL(page.url()).origin }]);
    await page.goto('/workflows/daily-cash-breaks?tab=settings');
    await expect(page.getByRole('switch', { name: 'Prepare ahead' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit steps' })).toBeVisible();
    // On Monday On its own hasn't been earned yet: the switch is there, off and unavailable, and says when it will be.
    const own = page.getByRole('switch', { name: 'On its own' });
    await expect(own).toBeDisabled();
    await expect(own).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByRole('region', { name: 'On its own' })).toContainText('Tend offers this once 95% of its last 20 runs are accepted as they were');
    await expect(page.getByRole('region', { name: 'Autonomy path' }).getByRole('link', { name: 'Change it in Settings' })).toHaveAttribute('href', '/workflows/daily-cash-breaks?tab=settings');
  });

  test('editing a step that has no skill keeps it without one, and the form keeps a keyboard user’s place', async ({ page }) => {
    await login(page);
    // The corporate action step names a skill not made yet: the editor says "No skill yet", never the skill's id.
    await page.goto('/workflows/lic?edit=1');
    const lic = page.locator('.flowpanel [data-step="2"]');
    await expect(lic).toContainText('No skill yet');
    await expect(lic).not.toContainText('license');
    await lic.getByRole('button', { name: 'Edit step 2' }).click();
    await expect(page.getByLabel('Step name')).toBeFocused();
    await expect(page.getByLabel('Which skill').locator('option:checked')).toHaveText('No skill yet: create one later');
    await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
    await expect(lic.getByRole('button', { name: 'Edit step 2' })).toBeFocused();
    // A drafted step with no skill used to get the first skill in the list (Match and explain cash breaks) when its words were edited.
    await page.goto('/workflows/new');
    await page.getByRole('button', { name: 'Use the sample SSI procedure' }).click();
    const step2 = page.locator('.flowpanel [data-step="2"]');
    await expect(step2).toContainText('No skill yet');
    await step2.getByRole('button', { name: 'Edit step 2' }).click();
    await page.getByLabel('Step name').fill('Check the letter is signed and on letterhead');
    await page.getByRole('button', { name: 'Save step' }).click();
    await expect(step2).toContainText('Check the letter is signed and on letterhead');
    await expect(step2).toContainText('No skill yet');
    await expect(step2).not.toContainText('Match and explain cash breaks');
    await expect(step2.getByRole('button', { name: 'Edit step 2' })).toBeFocused();
    // Adding a step focuses its name; Cancel goes back to the Add button.
    await page.getByRole('button', { name: 'Add a step here' }).first().click();
    await expect(page.getByLabel('Step name')).toBeFocused();
    await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
    await expect(page.getByRole('button', { name: 'Add a step here' }).first()).toBeFocused();
  });

  test('adds and deletes a preference', async ({ page }) => {
    await login(page);
    await page.goto('/workflows/payq');
    await page.getByRole('tab', { name: 'Improve' }).click();
    const prefs = page.getByRole('region', { name: 'How you like it done' });
    await prefs.getByLabel('Add a preference').fill('Mention the custodian reference');
    await prefs.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(prefs.getByText('Mention the custodian reference')).toBeVisible();
    await prefs.getByRole('button', { name: 'Delete “Mention the custodian reference”' }).click();
    await expect(prefs.getByText('Mention the custodian reference')).toHaveCount(0);
    // From the keyboard, Delete takes its row away and focus goes on to the next row, not to the top of the page.
    for (const t of ['Show wires first', 'Round to the cent']) {
      await prefs.getByLabel('Add a preference').fill(t);
      await prefs.getByRole('button', { name: 'Add', exact: true }).click();
      await expect(prefs.getByText(t)).toBeVisible();
    }
    await prefs.getByRole('button', { name: 'Delete “Show wires first”' }).focus();
    await page.keyboard.press('Enter');
    await expect(prefs.getByText('Show wires first')).toHaveCount(0);
    await expect(prefs.getByRole('button', { name: 'Delete “Round to the cent”' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(prefs.getByText('Round to the cent')).toHaveCount(0);
    await expect(prefs.locator(':focus')).toHaveCount(1);
  });
});

test.describe('Skill page', () => {
  test('shows the summary, what it learned and the tabs', async ({ page }) => {
    await login(page);
    await page.goto('/workflows/nda');
    await page.getByRole('link', { name: /Match and explain cash breaks v1\.3/ }).click();
    await expect(page.getByRole('heading', { name: 'Match and explain cash breaks', level: 1 })).toBeVisible();
    await expect(page.getByText('Breaks over $1M (escalate), or anything that moves cash')).toBeVisible();
    await expect(page.getByRole('region', { name: 'What it learned' }).getByText('Added the duplicate-entry check')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your preferences for this skill' }).getByText('Show open breaks first')).toBeVisible();
    await page.getByRole('tab', { name: 'Instructions' }).click();
    await expect(page.getByLabel('SKILL.md')).toHaveValue(/name: /);
    await expect(page.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('tab', { name: 'Examples' }).click();
    await expect(page.getByText('Northbridge EUR statement, duplicate fee (saved answer 07)')).toBeVisible();
    // Saved answers belong to the skill, so a teammate's pinned answer from another test can show here too.
    await expect(page.getByText('Pinned', { exact: true }).first()).toBeVisible();
    await page.getByRole('link', { name: 'All skills' }).click();
    await expect(page.getByRole('tab', { name: 'Skills library (15)' })).toHaveAttribute('aria-selected', 'true');
  });
});

// Read-only: it never finishes setup, so Sarah's setup stays unfinished for the other tests.
test.describe('Setup', () => {
  test('work Tend already found isn\u2019t added twice, and the statement to try goes with its work', async ({ page }) => {
    await login(page);
    await page.goto('/onboarding');
    await page.getByRole('button', { name: 'Show me my work' }).click();
    await page.getByRole('button', { name: 'Look through my last 30 days' }).click();
    await expect(page.getByRole('heading', { name: 'Here\u2019s the work you do' })).toBeVisible({ timeout: 10000 });
    const box = page.getByLabel('Add work Tend missed');
    const add = page.getByRole('button', { name: 'Add', exact: true });
    // Typing a workflow Tend found ticks it (again) instead of adding a second one.
    await page.getByLabel('Position breaks').uncheck();
    await box.fill('position breaks');
    await add.click();
    await expect(page.getByText('Position breaks was already on your list, so it\u2019s ticked again.')).toBeVisible();
    await expect(page.getByLabel('Position breaks')).toBeChecked();
    await expect(page.locator('.obtile', { hasText: 'Position breaks' })).toHaveCount(1);
    await box.fill('Cash forecast for Treasury');
    await add.click();
    await box.fill('cash forecast for treasury');
    await add.click();
    await expect(page.getByText('Cash forecast for Treasury is already added.')).toBeVisible();
    await expect(page.locator('.obtile', { hasText: 'Cash forecast for Treasury' })).toHaveCount(1);
    // Typing work Tend already spotted is in the story spec: another page test dismisses the spotted suggestion.
    // Unticking Daily cash breaks drops this morning's statement from the last step.
    await page.getByRole('button', { name: 'That\u2019s my work' }).click();
    await page.getByRole('button', { name: 'See how it gets better' }).click();
    await expect(page.getByRole('button', { name: 'Try this morning\u2019s statement' })).toBeVisible();
    await page.locator('.obseg').nth(2).click();
    await page.getByLabel('Daily cash breaks').uncheck();
    await page.getByRole('button', { name: 'That\u2019s my work' }).click();
    await page.getByRole('button', { name: 'See how it gets better' }).click();
    await expect(page.getByRole('heading', { name: 'It gets better' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Go to Home' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try this morning\u2019s statement' })).toHaveCount(0);
  });
});
