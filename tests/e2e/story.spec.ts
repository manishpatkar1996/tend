import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from './fixtures';

test.describe.configure({ mode: 'serial' });

async function signIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel(/password/i).fill('demo-pass');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/$/);
}
async function reset(page: Page) {
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByText('Northbridge Custody: Fund A cash statement').first()).toBeVisible();
}
const stage = (page: Page) => page.locator('.stages .stg.on');
// Next keeps the previous page mounted but hidden, so pick the visible control.
const btn = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).filter({ visible: true });

test('Monday: the Northbridge statement from Home through review, saved answer and the custodian query', async ({ page }) => {
  await signIn(page);
  await reset(page);
  // The count under Today agrees with the header: what needs Sarah, then what waits on someone else.
  await expect(page.getByRole('region', { name: 'Today' }).filter({ visible: true }).locator('.qh')).toContainText('3 for you, 2 waiting on others');
  // Set an item aside for later today, then undo it.
  // Reset refreshes Home in the background; retry until the sheet survives that refresh.
  await page.waitForLoadState('networkidle');
  await expect(async () => {
    if (!(await page.getByRole('dialog').count())) await page.locator('[data-task="in-lark"] .qopen').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Later today' }).click({ timeout: 3000 });
  }).toPass({ timeout: 20000 });
  await expect(page.getByText('Later today', { exact: true }).first()).toBeVisible();
  await expect(page.locator('[data-task="in-lark"]')).toContainText('Later');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('[data-task="in-lark"] .state')).toHaveText('Needs you');
  await page.locator('[data-task="in-lark"] .qrowact button').click();
  await expect(page).toHaveURL(/\/chat\/c/);
  await expect(page.getByText('Checking the inputs')).toBeVisible();
  await expect(page.getByText('The fund ledger isn\u2019t connected, so I\u2019ll ask you')).toBeVisible();
  await expect(stage(page)).toHaveText('Inputs');
  await expect(page.locator('.recent', { hasText: 'Northbridge Custody statement' })).toBeVisible();

  await page.getByRole('button', { name: 'Match the statement' }).click();
  const review = page.locator('.review');
  await expect(review.locator('.count')).toHaveText('9 matched, 2 explained, 1 open');
  await expect(stage(page)).toHaveText('Your review');
  // A screen reader hears what appeared, not only the button focus lands on.
  await expect(page.getByRole('status').filter({ hasText: 'Northbridge Custody statement is matched: 9 matched, 2 explained, 1 open. It waits for your review.' })).toHaveCount(1);
  await review.locator('[data-check="fx"] .quote').click();
  await expect(page.locator('.docpanel .clause.hl')).toContainText('$86,190.00');
  await page.getByRole('button', { name: 'Close document' }).click();

  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Nothing needed changing. Saved as an answer.')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'What I took from this chat: Nothing needed changing. Saved as an answer' })).toHaveCount(1);
  // Lantern opened by hand says where the run is now: reviewed, the draft is next. Not "waiting for your review".
  const lanBtn = page.locator('.chathead .lanbtn').filter({ visible: true });
  await lanBtn.click();
  const byHand = page.getByRole('complementary', { name: 'Lantern' });
  await expect(byHand).toContainText('You reviewed it. Next step: draft custodian queries.');
  await expect(byHand.getByRole('button', { name: 'Draft a custodian query' })).toBeVisible();
  await lanBtn.click();
  await expect(byHand).toHaveCount(0);
  // The review, its sources and the feedback bar have no serious accessibility problems (once the rows have faded in).
  await page.waitForTimeout(1500);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  await page.getByRole('button', { name: 'Draft a custodian query' }).click();
  await expect(page.locator('.formcard', { hasText: 'Hi Ravi' })).toBeVisible();
  await expect(page.getByText('Draft query to Northbridge Custody. Not sent.')).toBeVisible();
  await expect(stage(page)).toHaveText('Done');

  // A question in plain words gets an answer from the model (mock in tests), with the chat as context.
  await page.locator('#composer-input').filter({ visible: true }).fill('can you summarise where this is?');
  await page.keyboard.press('Enter');
  await expect(page.locator('.a', { hasText: '9 lines matched, 2 explained, 1 open. You accepted the review.' })).toBeVisible();
  // A "how do I" question opens Lantern with where that lives in Tend. Wait for the answer above to finish: a message sent while Tend is still answering stays in the box.
  await expect(page.locator('.a.live')).toHaveCount(0, { timeout: 15000 });
  await page.locator('#composer-input').filter({ visible: true }).fill('How do I add a rule so it waits for statements?');
  await page.keyboard.press('Enter');
  const how = page.getByRole('complementary', { name: 'Lantern' });
  await expect(how).toContainText('You asked how');
  await expect(how.getByRole('link', { name: 'Open Daily cash breaks settings' })).toHaveAttribute('href', '/workflows/daily-cash-breaks?tab=settings');

  // Memory: what Sarah says about how she works is remembered (Mem0 live, a local stand-in in tests) and shows on her twin.
  // A question for the model closes the how-to answer, so it doesn't sit beside the new reply.
  await page.locator('#composer-input').filter({ visible: true }).fill('Rachel Kim clears anything over $1,000,000, so loop her in.');
  await page.keyboard.press('Enter');
  await expect(how).toHaveCount(0);
  await expect(page.locator('.a.live')).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator('.a.reply').filter({ visible: true }).last()).not.toHaveText('');
  await page.getByRole('link', { name: 'Access' }).click();
  const remembered = page.getByRole('region', { name: 'Remembered from your chats' }).filter({ visible: true });
  // The memory is saved just after the reply shows, so the page may need a moment.
  await expect(async () => {
    await page.goto('/access?tab=knows');
    await expect(remembered).toContainText('Rachel Kim clears anything over an amount, so loop her in.', { timeout: 1500 });
  }).toPass({ timeout: 15000 });
  await remembered.getByRole('button', { name: /Delete memory/ }).click();
  await expect(remembered).toContainText('Nothing yet.');

  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.locator('[data-task="in-lark"]')).toHaveCount(0);

  // Adoption's live figures follow the page's own rule: one accepted run reads "1 of 1", not "100%".
  await page.goto('/adoption');
  const live = page.getByRole('region', { name: 'Live from this demo' });
  await expect(live).toContainText('1 of 1');
  await expect(live).toContainText('runs accepted');
  await expect(live).not.toContainText('100%');
  await page.getByRole('tab', { name: 'Lantern' }).click();
  // The parts add up to the total: Lantern opened by hand counts too.
  await expect(page.locator('.kpi').first()).toContainText(/0 stuck runs, 1 how-to question, \d opened by hand/);
  await expect(page.locator('.kpi').nth(3)).toContainText('None yet. Drafts, rules, forks and questions from Lantern count here');
  // Opened by hand says what was on screen: she opened it on the run's review.
  await expect(page.locator('.barrow', { hasText: 'Opened by hand' })).toContainText('on a run\u2019s review');
});

test('Halden from +: an edit is a skill gap, the missing EUR statement is context, a flag goes to tonight', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'New chat' }).click();
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await btn(page, 'Attach, run a workflow or add a skill').click();
  await btn(page, /Halden_Prime/).click();
  await btn(page, 'Send').click();
  await expect(page.getByText('Not in yet: it usually comes by 07:30')).toBeVisible();
  await expect(page.getByText('Fund, from what Tend knows: Fund A')).toBeVisible(); // learned on Monday
  await page.getByRole('button', { name: 'Match the statement' }).click();
  const review = page.locator('.review');
  await expect(review.locator('.couldnt')).toBeVisible();
  await review.locator('[data-check="fx"] .st').click();
  await page.locator('.menu').getByRole('menuitemradio', { name: 'Open' }).click();
  await expect(review.locator('[data-check="fx"] .edited')).toBeVisible();
  await review.locator('[data-check="ssi"] .flagbtn').click();
  await page.locator('.menu').getByRole('menuitem', { name: 'Should have escalated' }).click();
  await expect(review.locator('[data-check="ssi"] .flagbtn.on')).toBeVisible();
  // Lantern opens because the EUR statement wasn't in: what happened, what to do, why.
  const lantern = page.getByRole('complementary', { name: 'Lantern' });
  await expect(lantern).toContainText('The EUR statement hadn\u2019t arrived');
  await lantern.getByRole('button', { name: 'Add a rule: wait until 07:30 for every account' }).click();
  await expect(lantern.getByRole('button', { name: /Add a rule/ })).toBeDisabled();
  // The Lantern button in the chat header closes it, shows a dot while it has something, and ? opens it again.
  const lanBtn = page.locator('.chathead .lanbtn').filter({ visible: true });
  await lanBtn.click();
  await expect(lantern).toHaveCount(0);
  await expect(lanBtn.locator('.landot')).toBeVisible();
  await page.keyboard.press('?');
  await expect(lantern).toContainText('The EUR statement hadn\u2019t arrived');
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  // Feedback on the run: Partly, wrong answer.
  const fb = page.getByRole('group', { name: 'Feedback on this run' });
  await fb.getByRole('button', { name: 'Partly' }).click();
  await fb.getByRole('button', { name: 'Wrong answer' }).click();
  await fb.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByText(/Noted: wrong answer\. Tend tells you when it\u2019s fixed\./)).toBeVisible();
  const wrap = page.locator('.wrapcard');
  await expect(wrap.locator('.k')).toHaveText(['Skill gap', 'Missing context', 'For tonight\u2019s run']);
  await wrap.getByRole('button', { name: 'Always wait for the EUR statement' }).click();
  await expect(wrap.getByText(/Saved to What Tend knows/)).toBeVisible();
  // Update the skill: the rule is replayed against accepted answers, applied as v1.4, and can be undone.
  await wrap.getByRole('button', { name: 'Update the skill' }).click();
  const offer = page.locator('.offer');
  await expect(offer).toContainText(/still right\. Applied as v1\.4\./, { timeout: 15000 });
  await expect(offer).toContainText('FX breaks');
  await page.getByRole('link', { name: 'See what it learned' }).click();
  await expect(page.locator('.pagehead .skillchip')).toHaveText('v1.4');
  await expect(page.locator('.tli').first()).toContainText('Sarah\u2019s correction in chat');
  await page.goBack();
  await offer.getByRole('button', { name: 'Undo' }).click();
  await expect(offer).toContainText('Undone. Match and explain cash breaks is back to v1.3.');
  await page.getByRole('button', { name: 'Draft a custodian query' }).click();
  await expect(page.locator('.formcard', { hasText: 'Hi Tom' })).toBeVisible();
  // Adoption quotes the question the bar asked, and says what the answer that wasn't Yes said and why.
  await page.goto('/adoption');
  const live = page.getByRole('region', { name: 'Live from this demo' });
  await expect(live).toContainText('said Yes to \u201cDid this run do what you needed?\u201d');
  await expect(live).toContainText('1 said Partly. Why: wrong answer (1)');
  await expect(live).not.toContainText('Was this right');
  // Mock replies report no cache figure, so the chat count claims nothing about caching (it said "0% of input read from cache").
  await expect(live.getByText(/^chat answers?$/)).toBeVisible();
  await expect(live).not.toContainText('cache');
  // Core AI picks list skills in name order, even after her fixes changed Match and explain cash breaks (it moved to the end).
  await page.getByRole('tab', { name: 'People and opportunities' }).click();
  const picks = (await page.locator('#feed-Operations option').allTextContents()).slice(1);
  expect(picks).toEqual([...picks].sort((a, b) => a.localeCompare(b)));
});

test('@ runs a workflow and a single skill answers with a next step', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'New chat' }).click();
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.locator('#composer-input').filter({ visible: true }).fill('@posit');
  await page.keyboard.press('Enter');
  await expect(page.locator('.composer .wfchip', { hasText: 'Position breaks' }).filter({ visible: true })).toBeVisible();
  await btn(page, 'Send').click();
  await expect(page.getByText('Northbridge positions, Fund A')).toBeVisible();
  await page.getByRole('button', { name: 'Next: Draft a custodian query' }).click();
  await expect(page.getByText('Draft query to Northbridge')).toBeVisible();
  await page.getByRole('button', { name: 'Accept' }).last().click();
  await expect(page.locator('.pill', { hasText: 'Accepted' }).last()).toBeVisible();
  await reset(page);
});

test('Core AI picks: Alex features a skill for Operations and it shows on Sarah\u2019s Home', async ({ page }) => {
  await signIn(page);
  const featured = page.getByRole('region', { name: 'Featured for Operations' });
  await expect(featured.getByText('Match position breaks')).toBeVisible();
  await expect(featured.getByRole('button', { name: 'Try it now' })).toBeVisible();
  await btn(page, /Alex/).click();
  await expect(page.getByRole('heading', { name: 'Good morning, Alex' })).toBeVisible();
  await expect(page.getByRole('region', { name: /Featured for/ })).toHaveCount(0);
  // Where people get stuck doesn't speak of Wednesday's fork before it has happened.
  const stuck = page.getByRole('region', { name: 'Where people get stuck' }).filter({ visible: true });
  await expect(stuck).toContainText('No skill yet. Forking Match and explain cash breaks covers most of it');
  await expect(stuck).not.toContainText('forked');
  await page.getByRole('link', { name: 'Feature it for Operations' }).click();
  await expect(page.getByRole('tab', { name: 'People and opportunities' })).toHaveAttribute('aria-selected', 'true');
  await page.locator('#feed-Operations').selectOption({ label: 'Summarize meeting notes' });
  await expect(page.getByRole('region', { name: 'Core AI picks' }).getByText('Saved')).toBeVisible();
  await page.goto('/');
  await btn(page, /Sarah/).click();
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' })).toBeVisible();
  await expect(featured.getByText('Summarize meeting notes')).toBeVisible();
  await featured.getByRole('link', { name: 'See the skill' }).click();
  await expect(page.getByRole('heading', { name: 'Summarize meeting notes' })).toBeVisible();
  await page.goto('/adoption?tab=people');
  await page.locator('#feed-Operations').selectOption({ label: 'Nothing featured' });
  await expect(page.getByRole('region', { name: 'Core AI picks' }).getByText('Saved')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' })).toBeVisible();
  await expect(page.getByRole('region', { name: /Featured for/ })).toHaveCount(0);
  await reset(page);
  await expect(page.getByRole('region', { name: 'Featured for Operations' }).getByText('Match position breaks')).toBeVisible();
});

test('Monday: the position file and Priya\u2019s answer, accepted, count on Home\u2019s progress and map', async ({ page }) => {
  await signIn(page);
  await reset(page);
  await expect(page.getByRole('button', { name: 'Reset', exact: true }).filter({ visible: true })).toBeEnabled();
  const prog = page.getByRole('region', { name: 'Your progress' }).filter({ visible: true });
  await expect(prog.getByText('3 of 6')).toBeVisible();
  const home = async () => {
    await page.getByRole('link', { name: 'Home' }).filter({ visible: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Good morning, Sarah' }).filter({ visible: true })).toBeVisible();
  };
  // Match position breaks answers the position file; Accept is work done with Tend, so Position breaks is now in use.
  await page.locator('[data-task="in-bw"] .qrowact button').filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/chat\/[^/]+$/);
  await btn(page, 'Accept').click();
  await expect(page.getByText('Accepted').filter({ visible: true })).toBeVisible();
  await home();
  await expect(prog.getByText('4 of 6')).toBeVisible();
  await expect(prog).toContainText('17 min');
  // Priya's answer too; one thing is left, and the sentence says so in the singular.
  await page.locator('[data-task="msg-priya"] .qrowact button').filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/chat\/[^/]+$/);
  await btn(page, 'Accept').click();
  await expect(page.getByText('Accepted').filter({ visible: true })).toBeVisible();
  await home();
  await expect(page.locator('.sub').filter({ visible: true })).toContainText('1 thing today. Tend has the right workflow ready for it.');
  await expect(prog).toContainText('20 min');
  // Opening Home items a single skill answers isn't using @: that lesson is still to do (until run 97 it counted as done, 1 of 8).
  const lesson = page.getByRole('region', { name: 'Next lesson' }).filter({ visible: true });
  await expect(lesson).toContainText('0 of 8');
  await lesson.getByRole('button', { name: 'See all lessons' }).click();
  await expect(lesson.locator('.lessonlist li', { hasText: 'Use @ to run a skill on one item' })).not.toHaveClass(/done/);
  await reset(page);
});

test('Overnight: Monday to Wednesday, the fix is suggested, accepted, and Halden goes to Treasury', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await reset(page);
  // A second tab left on Monday's Home, to check it after the day moves on.
  const stale = await page.context().newPage();
  await stale.goto('/');
  await expect(stale.locator('[data-task="msg-priya"]')).toBeVisible();
  // Monday
  await page.locator('[data-task="in-lark"] .qrowact button').click();
  await btn(page, 'Match the statement').click();
  await page.locator('.review').filter({ visible: true }).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Nothing needed changing. Saved as an answer.')).toBeVisible();
  await btn(page, 'Next day').click();
  const night = page.getByRole('dialog', { name: 'Next day' });
  await expect(night.getByRole('heading', { name: 'Monday night' })).toBeVisible();
  await night.getByRole('button', { name: 'Start Tuesday' }).click({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: /Morning, Sarah/ })).toBeVisible();
  await expect(page.getByText('Your Northbridge match is now a saved answer.')).toBeVisible();
  // The old tab still lists Monday's items. Opening one says the demo moved on and shows Tuesday's Home, not an error.
  await stale.locator('[data-task="msg-priya"] .qrowact button').click();
  await expect(stale.getByRole('heading', { name: /^Morning, Sarah/ })).toBeVisible();
  await expect(stale.locator('[data-task="in-corv"]')).toBeVisible();
  await stale.close();
  // Tuesday
  await page.locator('[data-task="in-corv"] .qrowact button').filter({ visible: true }).click();
  await btn(page, 'Match the statement').click();
  await expect(page.getByRole('heading', { name: 'Halden Prime statement', level: 2 })).toBeVisible();
  const haldenChat = new URL(page.url()).pathname;
  const review = page.locator('.review').filter({ visible: true });
  await review.locator('[data-check="fx"] .st').click();
  await page.locator('.menu').filter({ visible: true }).getByRole('menuitemradio', { name: 'Open' }).click();
  await expect(review.locator('[data-check="fx"] .edited')).toBeVisible();
  await review.locator('[data-check="ssi"] .flagbtn').click();
  await page.locator('.menu').filter({ visible: true }).getByRole('menuitem', { name: 'Should have escalated' }).click();
  await expect(review.locator('[data-check="ssi"] .flagbtn.on')).toBeVisible();
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  await page.locator('.wrapcard').filter({ visible: true }).getByRole('button', { name: 'Just this once' }).click();
  await expect(page.getByText('Kept for this answer only.')).toBeVisible();
  // The workflow page tells the truth about this week's runs: Halden needed a fix, Northbridge is past its review.
  await page.goto('/workflows/daily-cash-breaks?tab=runs');
  const runsPanel = page.getByRole('region', { name: 'Recent runs' }).filter({ visible: true });
  const haldenRun = runsPanel.locator('.runitem', { hasText: 'Halden Prime statement' });
  await expect(haldenRun).toContainText('Needed a fix');
  await expect(haldenRun).not.toContainText('Waiting for your review');
  await haldenRun.locator('.runhead').click();
  await expect(haldenRun).toContainText('You flagged');
  await expect(haldenRun.getByRole('link', { name: 'Open the chat' })).toHaveAttribute('href', /\/chat\/c/);
  await expect(runsPanel.locator('.runitem', { hasText: 'Northbridge Custody statement' })).toContainText('Reviewed: ');
  await expect(runsPanel.locator('.runitem', { hasText: 'Northbridge Custody statement' })).not.toContainText('Waiting for your review');
  // The health band counts the run still waiting for her (Monday's draft), and takes her to it.
  await expect(page.locator('.hband').filter({ visible: true }).getByRole('link', { name: '1 needs you' })).toHaveAttribute('href', /\/chat\/c/);
  // The fix from her correction is drafted overnight: Home says so instead of pointing at a fix that isn't there yet.
  await page.getByRole('link', { name: 'Home' }).click();
  const lessonCard = page.getByRole('region', { name: 'Next lesson' }).filter({ visible: true });
  await expect(lessonCard).toContainText('Tend drafts a fix from your correction overnight');
  await expect(lessonCard.getByRole('button', { name: 'See the fix' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Your progress' }).filter({ visible: true })).toContainText('Your correction becomes a fix overnight');
  await btn(page, 'Next day').click();
  await expect(night.getByText('Removed names and numbers')).toBeVisible({ timeout: 15000 });
  await night.getByRole('button', { name: 'Start Wednesday' }).click({ timeout: 15000 });
  // Wednesday
  // Until she accepts it, the fix is a suggestion: the workflow's History and the skill's What it learned say it isn't live.
  await expect(page.getByRole('heading', { name: /Morning, Sarah/ }).filter({ visible: true })).toBeVisible();
  await page.goto('/workflows/daily-cash-breaks?tab=improve');
  const before = page.getByRole('region', { name: 'History' }).filter({ visible: true });
  await expect(before.locator('.lrow', { hasText: 'Match and explain cash breaks v1.5' }).locator('.pill')).toHaveText('Suggested, not live');
  await expect(before.locator('.lrow', { hasText: 'Match and explain cash breaks v1.4' }).locator('.pill')).toHaveText('Suggested, not live');
  await expect(before.locator('.lrow', { hasText: 'Match and explain cash breaks v1.3' }).locator('.pill')).toHaveText('Live');
  await page.goto('/skills/match-and-explain-cash-breaks');
  await expect(page.locator('.pagehead .skillchip')).toHaveText('v1.3');
  await expect(page.locator('.tli', { hasText: 'v1.5' })).toContainText('Suggested, not live');
  await expect(page.locator('.tli', { hasText: 'v1.3' })).not.toContainText('Suggested');
  // She sends Tuesday's Halden query before accepting the fix.
  await page.goto(haldenChat);
  await page.locator('.wnext').filter({ visible: true }).getByRole('button', { name: 'Draft a custodian query' }).click();
  await expect(page.getByText('Draft query to Halden Prime', { exact: false }).filter({ visible: true })).toHaveCount(1);
  // New chat says what she last did, read from what happened: until run 93 it said the Halden instruction change had gone
  // to Treasury from Wednesday whenever a Halden chat existed, before anything had.
  const newChatLine = async (text: string) => {
    await page.goto('/chat');
    await expect(page.getByRole('heading', { name: 'What\u2019s next, Sarah?' }).filter({ visible: true })).toBeVisible();
    await expect(page.locator('.wrap > p.sub').filter({ visible: true })).toHaveText(text);
  };
  await newChatLine('Last time you ran Daily cash breaks on the Halden Prime statement.');
  await page.goto('/');
  const fix = page.locator('.ritem', { hasText: 'Two fixes for Match and explain cash breaks' });
  await expect(fix).toContainText('Updates skill: Match and explain cash breaks, to v1.5');
  await fix.getByRole('button', { name: 'Accept' }).click();
  await expect(fix).toContainText('Applied as v1.5. The Halden statement was re-run and the instruction change went to Treasury.');
  await fix.getByRole('link', { name: 'See it' }).click();
  await expect(page.locator('.esccard').filter({ visible: true })).toContainText('Routed to Treasury');
  await expect(page.getByText('Re-run with Match and explain cash breaks v1.5, after you accepted the fix.')).toBeVisible();
  // Lantern follows the re-run: Tuesday's stuck panel about the EUR statement isn't left open beside it, the button has no
  // dot for it, and opened by hand Lantern says the re-run waits for her review.
  const reLan = page.getByRole('complementary', { name: 'Lantern' }).filter({ visible: true });
  await expect(reLan).toHaveCount(0);
  const reBtn = page.locator('.chathead .lanbtn').filter({ visible: true });
  await expect(reBtn.locator('.landot')).toHaveCount(0);
  await reBtn.click();
  await expect(reLan).toContainText('Tend has matched it. It\u2019s waiting for your review.');
  await expect(reLan).not.toContainText('EUR statement hadn\u2019t arrived');
  await expect(reLan.getByRole('button', { name: 'Go to the review' })).toBeVisible();
  // The re-run is its own run: Tuesday's draft doesn't count for it. It reads Your review, and once she accepts it only
  // its own wrap-up offers the custodian query (until run 80 none did, and the re-run waited for a draft forever),
  // which drafts it and finishes the run.
  await expect(stage(page)).toHaveText('Your review');
  await page.locator('.review').filter({ visible: true }).last().getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(stage(page)).toHaveText('Custodian query');
  const nextQuery = page.locator('.wnext').filter({ visible: true }).getByRole('button', { name: 'Draft a custodian query' });
  await expect(nextQuery).toHaveCount(1);
  await nextQuery.click();
  await expect(page.getByText('Draft query to Halden Prime', { exact: false }).filter({ visible: true })).toHaveCount(2);
  await expect(stage(page)).toHaveText('Done');
  await newChatLine('Halden\u2019s changed settlement instructions went to Treasury to verify.');
  // The accepted fix shows in the flow, marked new.
  await page.goto('/workflows/nda?tab=improve');
  await expect(page.locator('.newmark', { hasText: 'New in v1.5: checks for an FX fee' })).toBeVisible();
  // The suggested Treasury step, accepted on the Improve tab, lands in the flow marked new.
  const step = page.locator('.ritem', { hasText: 'Add a step: Treasury verifies changed settlement instructions' });
  await step.getByRole('button', { name: 'Accept' }).click();
  await expect(page.locator('.fname', { hasText: 'Treasury verifies changed settlement instructions' })).toContainText('New in v1.5');
  // History lists each skill's versions newest first, in the order the skills run.
  const history = page.getByRole('region', { name: 'History' }).filter({ visible: true });
  await expect(history.locator('.lrow b')).toHaveText(['Match and explain cash breaks v1.5', 'Match and explain cash breaks v1.4', 'Match and explain cash breaks v1.3', 'Match and explain cash breaks v1.2', 'Match and explain cash breaks v1.1', 'Draft a custodian query v1.2', 'Draft a custodian query v1.1']);
  await expect(history).not.toContainText('..');
  await expect(history.locator('.lrow', { hasText: 'Match and explain cash breaks v1.5' }).locator('.pill')).toHaveText('Live');
  await expect(history.locator('.lrow', { hasText: 'Match and explain cash breaks v1.4' }).locator('.pill')).toHaveText('Earlier');
  // The twin's Activity tab shows the week's real runs and nights.
  await page.goto('/access');
  await page.getByRole('tab', { name: 'Activity' }).click();
  const activity = page.locator('.lrow');
  await expect(activity.filter({ hasText: 'Ran Daily cash breaks on Halden Prime statement, re-run' })).toContainText('Wed');
  await expect(activity.filter({ hasText: 'Tue' }).filter({ hasText: 'Ran Daily cash breaks on Halden Prime statement' })).toHaveCount(1);
  await expect(activity.filter({ hasText: 'Ran Daily cash breaks on Northbridge Custody statement' })).toContainText('Mon');
  await expect(activity.filter({ hasText: /Learned from the day: \d suggestions? for you/ }).first()).toBeVisible();
  await expect(activity.filter({ hasText: 'Opened a ticket for Treasury' })).toBeVisible();
  // The accepted fix still counts on Thursday, after the night tidies up Wednesday's suggestions.
  await page.getByRole('link', { name: 'Home' }).click();
  await btn(page, 'Next day').click();
  await night.getByRole('button', { name: 'Start Thursday' }).click({ timeout: 15000 });
  const progressTiles = page.getByRole('region', { name: 'Your progress' }).filter({ visible: true });
  await expect(progressTiles).toContainText('fix you taught Tend');
  await expect(progressTiles).toContainText('Now part of the skill for everyone');
  // With On its own off, Thursday's statements still arrive on Today to match by hand.
  const today = page.getByRole('region', { name: 'Today' }).filter({ visible: true });
  await expect(today.locator('[data-task="in-sab"]')).toContainText('Halden Prime: Fund A cash statement');
  const thuStatement = today.locator('[data-task="in-kes-thu"]');
  await expect(thuStatement).toContainText('12 lines to match');
  await thuStatement.locator('.qrowact button').click();
  await expect(page.getByText('The EUR/USD settlement is $95 short.', { exact: false })).toBeVisible();
  // Opened and not answered yet, it stays on Today with where it is and a way back; Accept takes it off.
  const thuChat = new URL(page.url()).pathname;
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(thuStatement).toContainText('Matched. Waiting for your review.');
  await expect(thuStatement.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', thuChat);
  await thuStatement.getByRole('link', { name: 'Continue' }).click();
  await expect(page).toHaveURL(new RegExp(`${thuChat}$`));
  await btn(page, 'Accept').click();
  await expect(page.locator('.pill', { hasText: 'Accepted' }).filter({ visible: true })).toBeVisible();
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(today.locator('[data-task="in-sab"]')).toBeVisible();
  await expect(today.locator('[data-task="in-kes-thu"]')).toHaveCount(0);
  // Not right is saved too, so the answer stops waiting on her.
  await today.locator('[data-task="in-sab"] .qrowact button').click();
  await btn(page, 'Not right').click();
  await expect(page.locator('.pill', { hasText: 'Noted as not right' }).filter({ visible: true })).toBeVisible();
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(today.locator('[data-task="in-sab"]')).toHaveCount(0);
  // Adoption counts both answers, though a single skill's answer isn't a run: one accepted, one marked not right.
  await page.goto('/adoption');
  const live = page.getByRole('region', { name: 'Live from this demo' });
  await expect(live).toContainText(/1 of 2\s*answers from a single skill accepted/);
  await expect(live).toContainText('1 marked not right');
  await page.getByRole('link', { name: 'Home' }).click();
  // Not yet to On its own isn't a dead end: Home says where to turn it on, and Settings turns it on and takes it back in one click.
  // (Until run 101 Home said "Tend will ask again" and nothing did, and nowhere else could turn it on or off.)
  await btn(page, 'Not yet').click();
  await expect(page.getByText('OK. Every run still waits for your review. To let it run on its own later, open Daily cash breaks and go to Settings.')).toBeVisible();
  // Asking Lantern later says it has earned it and goes to the switch (until run 102 it quoted an "exceptions only" stop
  // with no control and linked to the workflow page's top).
  await page.locator('#composer-input').filter({ visible: true }).fill('How do I make it run on its own?');
  await page.keyboard.press('Enter');
  const own = page.getByRole('complementary', { name: 'Lantern' });
  await expect(own).toContainText('You asked how Daily cash breaks runs on its own. It has earned it: 19 of its last 20 runs were accepted as they were');
  await expect(own).not.toContainText('exceptions only');
  await own.getByRole('link', { name: 'Open Daily cash breaks settings' }).click();
  const ownSwitch = page.getByRole('switch', { name: 'On its own' });
  await expect(ownSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('region', { name: 'On its own' })).toContainText('It has earned it: 19 of its last 20 runs were accepted as they were');
  await ownSwitch.click();
  await expect(ownSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.apstop.on')).toHaveText('On its own');
  await ownSwitch.click();
  await expect(ownSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.apstop.on')).toHaveText('Review at the end');
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(btn(page, 'Not yet')).toHaveCount(0);
  await reset(page);
});

test('Onboarding, then Wednesday: fork the corporate action skill, edit steps, create a workflow and a skill, run on its own into Thursday', async ({ page }) => {
  test.setTimeout(150_000);
  await signIn(page);
  await reset(page);
  // Onboarding from the Home card.
  await page.getByRole('link', { name: 'Set up my workflows' }).click();
  await expect(page.getByRole('heading', { name: 'Most of your work has a pattern.' })).toBeVisible();
  await page.getByRole('button', { name: 'Show me my work' }).click();
  // Icons stay icon-sized (an unsized SVG once filled the whole Connect card).
  const biggestIcon = () => page.locator('main svg:not(.obviz), .scrollarea svg:not(.obviz)').evaluateAll((els) => Math.max(0, ...els.map((e) => e.getBoundingClientRect().width)));
  expect(await biggestIcon()).toBeLessThanOrEqual(32);
  await page.getByRole('button', { name: 'Look through my last 30 days' }).click();
  await expect(page.getByRole('heading', { name: 'Here\u2019s the work you do' })).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.oblane', { hasText: 'Daily' })).toContainText('Daily cash breaks');
  // Work that comes now and then shows its real count, not a weekly rate.
  await expect(page.locator('.oblane', { hasText: 'Now and then' })).toContainText('1 last month, 2 so far this month');
  expect(await biggestIcon()).toBeLessThanOrEqual(32);
  await page.getByLabel('Add work Tend missed').fill('Settlement instruction changes');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'That\u2019s my work' }).click();
  await expect(page.getByRole('heading', { name: 'Tend can do part of it' })).toBeVisible();
  await page.getByRole('button', { name: 'See how it gets better' }).click();
  await expect(page.getByRole('heading', { name: 'It gets better' })).toBeVisible();
  await page.getByRole('button', { name: 'Go to Home' }).click();
  await expect(page.getByRole('heading', { name: /Good morning, Sarah/ })).toBeVisible();
  await expect(page.getByText('Set up Tend for your work')).toHaveCount(0);

  // Move to Wednesday.
  const night = page.getByRole('dialog', { name: 'Next day' });
  for (const next of ['Tuesday', 'Wednesday']) {
    await btn(page, 'Next day').click();
    await night.getByRole('button', { name: `Start ${next}` }).click({ timeout: 15000 });
  }
  // Before the fork, the corporate action has a workflow but no skill: Home doesn't count it as ready.
  await expect(page.locator('[data-task="in-lic"]').filter({ visible: true })).toContainText('No skill yet');
  await expect(page.locator('.sub').filter({ visible: true })).toContainText('Tend has the right workflow ready for 3 of them.');
  // Run workflow from its page says the step has no skill, rather than show another skill's answer.
  await page.goto('/workflows/lic');
  await page.getByRole('link', { name: 'Run workflow' }).filter({ visible: true }).click();
  await btn(page, 'Send').click();
  await expect(page.getByText('Step 2, Match the corporate action, has no skill yet, so a run would stop there.', { exact: false })).toBeVisible();
  await expect(page.getByText(/Using Summarize a document/)).toHaveCount(0);
  // The workflow shows by its name in her message, not its id.
  await expect(page.locator('.u .wfchip').filter({ visible: true })).toHaveText('Corporate action breaks');
  await page.getByRole('link', { name: 'Home' }).click();
  // The corporate action: wrong skill, fork it, match it with the new skill.
  await page.locator('[data-task="in-lic"] .qrowact button').filter({ visible: true }).click();
  await expect(page.getByText('This is a corporate action, not a cash statement.')).toBeVisible();
  // Lantern opened here says why nothing matched and offers the fork, not the general "what Lantern is" panel.
  const licLan = page.locator('.chathead .lanbtn').filter({ visible: true });
  await licLan.click();
  const noticeLan = page.getByRole('complementary', { name: 'Lantern' });
  await expect(noticeLan).toContainText('no skill matches corporate actions yet');
  await expect(noticeLan.getByRole('button', { name: 'Fork a corporate action skill' })).toBeVisible();
  await licLan.click();
  await expect(noticeLan).toHaveCount(0);
  // After a question about the notice, the suggested "Which workflow fits this?" says no skill does the match yet and
  // points at the fork, not at @.
  await page.locator('#composer-input').filter({ visible: true }).fill('What does this notice show?');
  await page.keyboard.press('Enter');
  await expect(page.locator('.a.reply', { hasText: 'Larch Mining 2-for-1 split. It has 6 lines' })).toBeVisible();
  await expect(page.locator('.a.live')).toHaveCount(0, { timeout: 15000 });
  await page.getByRole('group', { name: 'Suggested questions' }).filter({ visible: true }).getByRole('button', { name: 'Which workflow fits this?' }).click();
  await expect(page.locator('.a.reply', { hasText: 'Corporate action breaks, but no skill does its match step yet, so a run would stop there.' })).toBeVisible();
  await expect(page.locator('.a.live')).toHaveCount(0, { timeout: 15000 });
  // The @ menu says the same, instead of "Runs every step".
  const composer = page.locator('#composer-input').filter({ visible: true });
  await composer.fill('@');
  await expect(page.locator('.attachmenu button', { hasText: 'Corporate action breaks' })).toContainText('Stops at a step with no skill yet');
  await expect(page.locator('.attachmenu button', { hasText: 'Daily cash breaks' })).toContainText('Runs every step');
  await composer.fill('');
  // On a phone the fork's long label wraps inside its button instead of running off the edge.
  await page.setViewportSize({ width: 390, height: 844 });
  const fork = btn(page, 'Fork Match and explain cash breaks into a corporate action skill');
  await expect.poll(() => fork.evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 720 });
  await btn(page, 'Fork Match and explain cash breaks into a corporate action skill').click();
  await expect(page.getByText('Match corporate action breaks v1.1 now does step 2, Match the corporate action, in your Corporate action breaks workflow.')).toBeVisible();
  // Forked but not matched yet: Home keeps the split on Today with Continue back to this chat.
  const licChat = new URL(page.url()).pathname;
  await page.getByRole('link', { name: 'Home' }).click();
  const lic = page.locator('[data-task="in-lic"]').filter({ visible: true });
  await expect(lic).toContainText('Skill ready. Next: match it in the chat.');
  await expect(lic).not.toContainText('No skill yet');
  await expect(lic.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', licChat);
  await lic.getByRole('link', { name: 'Continue' }).click();
  await expect(page).toHaveURL(new RegExp(`${licChat}$`));
  await btn(page, 'Match the corporate action with it').click();
  const review = page.locator('.review').filter({ visible: true });
  await expect(review.locator('.rhead')).toContainText('Match corporate action breaks v1.1');
  await expect(review.locator('.count')).toHaveText('6 matched, 1 explained, 0 open');
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Match corporate action breaks needs 3 saved answers before it counts as checked.')).toBeVisible();
  // Asking how to fix a result here points at the new skill, not the cash skill that was wrong for corporate actions.
  await page.locator('#composer-input').filter({ visible: true }).fill('How do I fix a wrong result?');
  await page.keyboard.press('Enter');
  const licHow = page.getByRole('complementary', { name: 'Lantern' }).filter({ visible: true });
  const learned = licHow.getByRole('link', { name: 'See what Match corporate action breaks has learned' });
  await expect(learned).toHaveAttribute('href', '/skills/match-corporate-action-breaks');
  await expect(licHow).not.toContainText('Match and explain cash breaks');
  // The long label wraps inside the narrow panel instead of running past its edge.
  await expect.poll(async () => (await learned.boundingBox())!.x + (await learned.boundingBox())!.width - ((await licHow.boundingBox())!.x + (await licHow.boundingBox())!.width)).toBeLessThan(0);
  // She says the answer helped; Alex sees it against the topic on Adoption (below).
  await licHow.getByRole('button', { name: 'Yes' }).click();
  await expect(licHow).toContainText('Thanks. This helps Lantern know what works.');
  await licHow.getByRole('button', { name: 'Close' }).click();
  // The split matched with Tend counts toward its workflow, by the month (it comes a few times a month, not weekly).
  await page.goto('/workflows/lic');
  await expect(page.locator('.hbstat', { hasText: 'with Tend' }).filter({ visible: true })).toContainText(/1 of 2\s*this month with Tend/);
  // With the skill forked, Lantern no longer says the step has none.
  await page.locator('.wfdhead .lanbtn').filter({ visible: true }).click();
  await expect(page.getByRole('complementary', { name: 'Lantern' })).toContainText('Nothing is stuck');
  await expect(page.getByRole('complementary', { name: 'Lantern' })).not.toContainText('no skill yet');
  // Run workflow now asks for the notice, to match with the new skill.
  await page.getByRole('link', { name: 'Run workflow' }).filter({ visible: true }).click();
  await btn(page, 'Send').click();
  await expect(page.getByText('Attach the notice with + and I\u2019ll match it with Match corporate action breaks v1.1.')).toBeVisible();
  await page.goto('/workflows');
  const licRow = page.locator('[data-workflow="lic"]').filter({ visible: true });
  await expect(licRow).toContainText('A few times a month');
  await expect(licRow.locator('.wfr-cov')).toHaveText('1 of 2 this month');

  // On its own from Wednesday, Ready for you on Thursday.
  await page.getByRole('link', { name: 'Home' }).click();
  await btn(page, 'Let it run on its own').click();
  await expect(page.getByText('On its own is on. New statements are matched as they arrive.')).toBeVisible();
  await btn(page, 'Next day').click();
  await night.getByRole('button', { name: 'Start Thursday' }).click({ timeout: 15000 });
  await expect(page.getByText('On its own matched 2 new statements this morning.')).toBeVisible();
  await expect(page.locator('[data-state="ready"]').filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Next lesson' }).filter({ visible: true })).toContainText('Correct a result and say why');
  // No correction all week and Halden never opened: the lesson points at a match she can still correct.
  await expect(page.getByRole('region', { name: 'Next lesson' }).filter({ visible: true }).getByRole('button', { name: 'Review the Halden match' })).toBeVisible();
  // The matches name the skill version that is live (no fix was accepted this week), as the chat they open does.
  await expect(page.locator('[data-task="rd-kes-thu"]').filter({ visible: true })).toContainText('Matched at 07:13 with Match and explain cash breaks v1.3');
  // The workflow page knows they're waiting, though they aren't runs: Lantern and "need you" point at Today.
  await page.goto('/workflows/nda');
  await expect(page.locator('.wfdhead .landot')).toBeVisible();
  await expect(page.locator('.hbwait')).toHaveText('2need you');
  await expect(page.locator('.hbwait')).toHaveAttribute('href', '/');
  await page.locator('.wfdhead .lanbtn').click();
  const wfLantern = page.getByRole('complementary', { name: 'Lantern' });
  await expect(wfLantern).toContainText('2 matches are waiting for you');
  await expect(wfLantern).toContainText('Northbridge Custody: Fund A cash statement. Tend matched it on its own at 07:13: 11 matched, 1 explained. 1 more on Today.');
  await expect(wfLantern.getByRole('link', { name: 'Review it on Today' })).toHaveAttribute('href', '/');
  await page.keyboard.press('Escape');

  // Edit the cash breaks workflow's steps.
  await page.goto('/workflows/nda');
  await page.getByRole('link', { name: 'Edit steps' }).click();
  await page.getByRole('button', { name: 'Add a step here' }).nth(3).click();
  await page.getByLabel('Step name').fill('Tell Rachel about breaks over $1,000,000');
  await page.getByRole('radio', { name: /Tend, automatically/ }).click();
  await page.getByLabel('Only when (optional)').fill('Only when the amount is over $1,000,000');
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.getByRole('button', { name: 'Save steps' }).click();
  await expect(page.locator('[data-step="4"] .fname')).toHaveText('Tell Rachel about breaks over $1,000,000');

  // Create a workflow from a suggestion, and a skill from a description.
  await page.goto('/workflows/new?from=vsetup');
  await expect(page.getByRole('heading', { name: 'Set up a suggested workflow' })).toBeVisible();
  await page.getByRole('button', { name: 'Try it on 3 past examples' }).click();
  const trial = page.getByRole('region', { name: 'Try it on past examples' });
  await trial.locator('[data-example="0"]').getByRole('button', { name: 'Approve' }).click();
  await trial.locator('[data-example="1"]').getByRole('button', { name: 'Approve' }).click();
  await trial.locator('[data-example="2"]').getByRole('button', { name: 'Fix it' }).click();
  await expect(trial).toContainText('3 become this workflow\u2019s first saved answers');
  await page.getByRole('button', { name: 'Turn it on' }).click();
  await expect(page.getByRole('heading', { name: 'Settlement instruction changes', level: 1 })).toBeVisible();
  // A new workflow with a step that has no skill says so under Needs attention, and its Treasury step isn't marked as a new lesson.
  await expect(page.getByRole('region', { name: 'Needs attention' }).filter({ visible: true }).locator('[data-attn="gap"] b')).toHaveText('Step 2: Check against our instruction list');
  await expect(page.locator('.fname', { hasText: 'Treasury verifies by call-back' }).locator('.newmark')).toHaveCount(0);
  // Or draft one from the team's procedure document.
  await page.goto('/workflows/new');
  await page.getByRole('button', { name: 'Use the sample SSI procedure' }).click();
  await expect(page.getByText(/Your procedure says \u201clarge\u201d in step 5\. Above what amount\?/)).toBeVisible();
  await expect(page.locator('.fname', { hasText: 'You review everything' }).first()).toBeVisible();
  // Prepare ahead in the workflow's settings.
  await page.goto('/workflows/nda?tab=settings');
  await page.getByRole('switch', { name: 'Prepare ahead' }).click();
  await expect(page.getByRole('switch', { name: 'Prepare ahead' })).toHaveAttribute('aria-checked', 'true');
  await page.goto('/skills/new');
  await page.getByRole('button', { name: 'Describe' }).click();
  await page.getByLabel('Name').fill('Check new settlement instructions');
  await page.getByLabel('What it should do').fill('Check the broker letter is signed and on letterhead');
  await page.getByRole('button', { name: 'Draft the skill' }).click();
  await expect(page.getByRole('heading', { name: 'Check new settlement instructions', level: 1 })).toBeVisible();
  await expect(page.getByText('New, not yet checked')).toBeVisible();
  // Alex's Adoption follows the fork: the corporate action ask has a skill now, and he can feature it in one press.
  await page.goto('/');
  await btn(page, /Alex/).click();
  await expect(page.getByRole('heading', { name: /Morning, Alex/ })).toBeVisible();
  await page.goto('/adoption?tab=people');
  const pull = page.getByRole('region', { name: 'Where the pull is' });
  await expect(pull).toContainText('6 asks by 4 people. Sarah forked Match corporate action breaks.');
  await expect(pull.getByRole('link', { name: 'Fork a skill' })).toHaveCount(0);
  await pull.getByRole('button', { name: 'Feature it for Operations' }).click();
  await expect(pull.getByText('Featured for Operations')).toBeFocused();
  await expect(page.getByRole('region', { name: 'Core AI picks' }).getByText('Saved')).toBeVisible();
  await expect(page.locator('#feed-Operations')).toHaveValue('license');
  // His Home follows: the corporate action row names who forked it and says it's featured, not "feature it".
  await page.goto('/');
  const stuckNow = page.getByRole('region', { name: 'Where people get stuck' }).filter({ visible: true });
  await expect(stuckNow).toContainText('Sarah forked Match corporate action breaks. Featured for Operations');
  await expect(stuckNow).not.toContainText('feature it');
  await page.goto('/adoption?tab=people');
  await expect(page.getByRole('heading', { name: 'Where the pull is' })).toBeVisible();
  // Lantern's how-to topics are named by what was asked, with how often the answer helped.
  await page.getByRole('tab', { name: 'Lantern' }).click();
  const topics = page.getByRole('region', { name: 'How-to topics' });
  await expect(topics.locator('.barlabel')).toHaveText(['Correcting a resultHelped 1 of 1']);
  // The workflow page's Lantern counts too: Sarah opened it twice there, beside the notice's Lantern in the chat.
  await expect(page.locator('.barrow', { hasText: 'Opened by hand' })).toContainText('2 on a workflow page, 1 on a corporate action notice');
  await reset(page);
});

test('The demo reset link puts the story back to Monday, after signing in if needed', async ({ page }) => {
  await signIn(page);
  await page.locator('[data-task="in-lark"] .qrowact button').click();
  await expect(page).toHaveURL(/\/chat\/c/);
  await expect(page.locator('.recent', { hasText: 'Northbridge Custody statement' })).toBeVisible();
  await page.context().clearCookies();
  await page.goto('/reset');
  await expect(page).toHaveURL(/\/login\?next=%2Freset/);
  await page.getByLabel(/password/i).fill('demo-pass');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' })).toBeVisible();
  await expect(page.locator('.side').getByText('No chats yet')).toBeVisible();
  await page.goto('/reset?as=mike');
  await expect(page.getByRole('heading', { name: 'Good morning, Mike' })).toBeVisible();
  // Home still loading when a reset starts (from another tab, or the link) waits for the reseed instead of failing.
  for (let i = 0; i < 3; i++) {
    const loading = page.goto('/', { waitUntil: 'commit' });
    await page.waitForTimeout(i * 30);
    await page.request.get('/reset?as=mike', { maxRedirects: 0 });
    await loading;
    await expect(page.getByRole('heading', { name: 'Good morning, Mike' }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('This page didn’t load')).toHaveCount(0);
  }
  await reset(page);
});

test('Lantern after the 07:30 rule: the next Halden run is held, Lantern says why and where to change it, the workflow page points at the waiting runs', async ({ page }) => {
  await signIn(page);
  await reset(page);
  const halden = async () => {
    await page.getByRole('link', { name: 'New chat' }).click();
    await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
    await btn(page, 'Attach, run a workflow or add a skill').click();
    await btn(page, /Halden_Prime/).click();
    await btn(page, 'Send').click();
    await page.getByRole('button', { name: 'Match the statement' }).click();
  };
  const lantern = page.getByRole('complementary', { name: 'Lantern' });
  await halden();
  await lantern.getByRole('button', { name: 'Add a rule: wait until 07:30 for every account' }).click();
  await expect(lantern.getByRole('button', { name: /Add a rule/ })).toBeDisabled();
  // Asked how to add a rule, Lantern says the 07:30 rule is already on instead of offering it again.
  await page.locator('#composer-input').filter({ visible: true }).fill('How do I add a rule?');
  await page.keyboard.press('Enter');
  await expect(lantern).toContainText('Your rule \u201cWait until 07:30 for every account\u2019s statement\u201d is on.');
  await expect(lantern.getByRole('button', { name: /Add a rule/ })).toHaveCount(0);
  await halden();
  await expect(page.getByText('Waiting, as your input rule asks.')).toBeVisible();
  await expect(lantern).toContainText('Tend is waiting, as your input rule asks');
  await expect(lantern.getByRole('button', { name: /Add a rule/ })).toHaveCount(0);
  await expect(lantern.getByRole('link', { name: 'Change or turn off the rule' })).toHaveAttribute('href', '/workflows/daily-cash-breaks?tab=settings');
  await lantern.getByRole('button', { name: 'Ask Tend about this run' }).click();
  await expect(page.getByText(/is holding it\. Once it\u2019s there, run the workflow again\./)).toBeVisible();
  // Asked how to run it, Lantern says what the held run needs (the stuck panel's words and buttons), not only where it is.
  await page.locator('#composer-input').filter({ visible: true }).fill('How do I run this?');
  await page.keyboard.press('Enter');
  await expect(lantern).toContainText('You asked how to run this. Tend is waiting, as your input rule asks');
  await expect(lantern).toContainText('Once it\u2019s in, run the workflow again.');
  await expect(lantern.getByRole('button', { name: 'Draft a query asking for the EUR statement' })).toBeVisible();
  // "Change or turn off the rule" opens the workflow on Settings, where the rule's switch is.
  await lantern.getByRole('link', { name: 'Change or turn off the rule' }).click();
  await expect(page.getByRole('heading', { name: 'Daily cash breaks', level: 1 })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('region', { name: 'Input rules' }).getByRole('switch', { name: /07:30/ })).toBeVisible();
  // On the workflow page, Lantern points at what needs Sarah now, not last week's learned fix.
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.locator('.wfdhead .landot')).toBeVisible();
  await page.locator('.wfdhead .lanbtn').click();
  const wl = page.getByRole('complementary', { name: 'Lantern' });
  await expect(wl).toContainText('2 runs are waiting for you');
  await expect(wl).toContainText('Held by your input rule until the EUR statement arrives');
  await expect(wl.getByRole('link', { name: 'Open the chat' })).toHaveAttribute('href', /\/chat\/c/);
  await page.keyboard.press('Escape');
  // Adoption doesn't count runs that haven't finished as turned down: one waits for review, one is held.
  await page.goto('/adoption');
  const live = page.getByRole('region', { name: 'Live from this demo' });
  await expect(live).toContainText('No runs reviewed yet');
  await expect(live).toContainText('1 waiting for review, 1 stopped before a result');
  await expect(live).not.toContainText('0 of 2');
  await page.getByRole('tab', { name: 'Lantern' }).click();
  const through = page.locator('.kpi', { hasText: 'Got the run through' });
  await expect(through).toContainText('2 runs not finished yet');
  await expect(through).not.toContainText('0 of');
  await page.goto('/');
  await reset(page);
});

test('A statement opened and left half done stays on Today with Continue; Next lesson goes back to its chat', async ({ page }) => {
  await signIn(page);
  await reset(page);
  const night = page.getByRole('dialog', { name: 'Next day' });
  // Reset ends with a redirect to Home; wait for it, or it remounts the page under the Next day overlay.
  await expect(page.getByRole('button', { name: 'Reset', exact: true }).filter({ visible: true })).toBeEnabled();
  // Monday's position file, opened and left: she has tried Match position breaks now.
  const posTip = 'You haven\u2019t tried Match position breaks.';
  await expect(page.locator('[data-task="in-bw"]').filter({ visible: true })).toContainText(posTip);
  await page.locator('[data-task="in-bw"] .qrowact button').filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/chat\/[^/]+$/);
  await page.getByRole('link', { name: 'Home' }).filter({ visible: true }).first().click();
  await expect(page.locator('[data-task="in-bw"] .state').filter({ visible: true })).toHaveText('Started');
  // The aged dividend break (it carries over every day) set aside for later today.
  const aged = page.locator('[data-task="w-nw"]').filter({ visible: true });
  await aged.locator('.qopen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Later today' }).click();
  await expect(aged.locator('.state')).toHaveText('Later');
  await expect(page.locator('.setaside').filter({ visible: true })).toContainText('to Later today');
  await btn(page, 'Next day').click();
  await expect(night.getByRole('heading', { name: 'Monday night' })).toBeVisible({ timeout: 15000 });
  await night.getByRole('button', { name: 'Start Tuesday' }).click({ timeout: 15000 });
  // Tuesday morning it's back on Today, and Monday's "Moved ... Undo" note is gone. It used to stay under Later today every day after.
  await expect(aged.locator('.state')).toHaveText('Waiting');
  await expect(page.getByText('Later today', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.locator('.setaside').filter({ visible: true })).toHaveCount(0);
  // Tuesday's position file keeps its tip but no longer says she hasn't tried the skill.
  const posTue = page.locator('[data-task="in-bw-tue"]').filter({ visible: true });
  await expect(posTue).toContainText('Position files took you about 40 minutes each last week.');
  await expect(posTue).not.toContainText(posTip);
  const lesson = page.getByRole('region', { name: 'Next lesson' }).filter({ visible: true });
  await expect(lesson).toContainText('Correct a result and say why');
  // Open Halden from the lesson, then come back without correcting anything.
  await lesson.getByRole('button', { name: 'Open the Halden statement' }).click();
  await expect(page).toHaveURL(/\/chat\/[^/]+$/);
  const chatUrl = page.url();
  await page.getByRole('link', { name: 'Home' }).filter({ visible: true }).first().click();
  await expect(page.getByRole('heading', { name: /Morning, Sarah/ }).filter({ visible: true })).toBeVisible();
  // Today keeps the half-done statement, says what it waits for, and Continue goes back to the same chat.
  const row = page.locator('[data-task="in-corv"]').filter({ visible: true });
  await expect(row.locator('.state')).toHaveText('Started');
  await expect(row).toContainText('Tend needs an answer from you to carry on.');
  await expect(row.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', new URL(chatUrl).pathname);
  await expect(page.locator('.sub').filter({ visible: true })).toContainText('3 things today');
  // The lesson goes back to its chat too, rather than starting a second run.
  await expect(lesson).toContainText('Correct a result and say why');
  await lesson.getByRole('link', { name: 'Open the Halden chat' }).click();
  await expect(page).toHaveURL(chatUrl);
  await page.getByRole('link', { name: 'Home' }).filter({ visible: true }).first().click();
  await row.getByRole('link', { name: 'Continue' }).click();
  await expect(page).toHaveURL(chatUrl);
  await expect(page.locator('.side .recent', { hasText: 'Halden' })).toHaveCount(1);
  // The night tells the truth about a run left half done: it stopped for an answer, it wasn't accepted.
  await btn(page, 'Next day').click();
  await expect(night.getByRole('heading', { name: 'Tuesday night' })).toBeVisible({ timeout: 15000 });
  await expect(night).toContainText('1 run, stopped before a result');
  await expect(night).not.toContainText('accepted with no corrections');
  await night.getByRole('button', { name: 'Start Wednesday' }).click({ timeout: 15000 });
  await expect(page.locator('.top')).toContainText('Sarah, Wednesday');
  await page.goto('/');
  await reset(page);
});

test('Setup on Tuesday: Enter adds missing work once, the cards count what is still ticked, and the last screen opens Tuesday\u2019s statement', async ({ page }) => {
  await signIn(page);
  await reset(page);
  const night = page.getByRole('dialog', { name: 'Next day' });
  await expect(page.getByRole('button', { name: 'Reset', exact: true }).filter({ visible: true })).toBeEnabled();
  await btn(page, 'Next day').click();
  await night.getByRole('button', { name: 'Start Tuesday' }).click({ timeout: 15000 });
  await expect(page.getByText('Demo day: Tuesday').first()).toBeVisible();
  await page.getByRole('link', { name: 'Set up my workflows' }).filter({ visible: true }).click();
  await btn(page, 'Show me my work').click();
  await btn(page, 'Look through my last 30 days').click();
  await expect(page.getByRole('heading', { name: 'Here\u2019s the work you do' })).toBeVisible({ timeout: 10000 });
  // Enter adds the work; the same work typed again isn't added twice.
  const extra = page.getByLabel('Add work Tend missed');
  for (const name of ['Broker commission checks', 'broker commission checks ']) {
    await extra.fill(name);
    await extra.press('Enter');
    await expect(extra).toHaveValue('');
  }
  await expect(page.locator('.obtile', { hasText: 'Added by you' })).toHaveCount(1);
  // Setup keeps five added pieces of work (as the server does), then says where to add more.
  for (const name of ['FX confirmations', 'Fee accruals', 'Margin calls', 'Dividend claims']) {
    await extra.fill(name);
    await extra.press('Enter');
  }
  await expect(page.locator('.obtile', { hasText: 'Added by you' })).toHaveCount(5);
  await expect(page.getByText('That’s 5 added. Add more later from Workflows with Create a workflow.')).toBeVisible();
  await expect(extra).toHaveCount(0);
  // Added work can be unticked again (it had no label and couldn't be, so a typo became a workflow): the box comes back,
  // and it can't be ticked back in past five.
  const margin = page.getByRole('checkbox', { name: /Margin calls/ });
  await margin.uncheck();
  await expect(extra).toBeVisible();
  await extra.fill('Cash forecast');
  await extra.press('Enter');
  await expect(page.getByText('That’s 5 added. Add more later from Workflows with Create a workflow.')).toBeVisible();
  await margin.click();
  await expect(margin).not.toBeChecked();
  await expect(page.getByText('That’s 5 added. Untick one to add Margin calls back.')).toBeVisible();
  // Untick one of the three Tend fits best: the next screen says two, not three.
  await page.locator('.obtile', { hasText: 'Position breaks' }).locator('input').uncheck();
  await btn(page, 'That\u2019s my work').click();
  await expect(page.getByRole('heading', { name: 'Tend can do part of it' })).toBeVisible();
  await expect(page.getByText('The two that take you longest and fit best.')).toBeVisible();
  await expect(page.locator('.obcard')).toHaveCount(2);
  // The times are the workflow's own, the same as its page shows ("9 min typical, was 45 min").
  await expect(page.locator('.obcard', { hasText: 'Daily cash breaks' }).locator('.obtime')).toContainText('45 min 9 min each time');
  await btn(page, 'See how it gets better').click();
  // On Tuesday "this morning's statement" is Halden's, not Monday's Northbridge, and the button opens it.
  await btn(page, 'Try this morning\u2019s statement').click();
  await expect(page).toHaveURL(/\/chat\/[^/]+$/);
  await expect(page.getByRole('heading', { name: /Halden/ }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Checking the inputs')).toBeVisible();
  // The unticked work wasn't added; the rest was.
  await page.goto('/workflows');
  await expect(page.getByText('Cash forecast', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Margin calls', { exact: true })).toHaveCount(0);
  await page.goto('/');
  await reset(page);
});

// Starting a statement from setup isn't reviewing it: the lesson about a line's sources used to count as done (and Home moved on to
// "Ask Tend about a break in chat", 1 of 8) while the run still waited on its two questions. And going back to setup after adding
// work counted the fixed "6 kinds of work" above seven tiles.
test('Setup on Monday: trying the statement leaves the sources lesson until she reviews it, and setup counts the work she added', async ({ page }) => {
  await signIn(page);
  await reset(page);
  await expect(page.getByRole('button', { name: 'Reset', exact: true }).filter({ visible: true })).toBeEnabled();
  const lesson = page.getByRole('region', { name: 'Next lesson' }).filter({ visible: true });
  await expect(lesson).toContainText('Open a line\u2019s sources before you accept');
  await expect(lesson).toContainText('0 of 8');
  await page.getByRole('link', { name: 'Set up my workflows' }).filter({ visible: true }).click();
  await btn(page, 'Show me my work').click();
  await btn(page, 'Look through my last 30 days').click();
  await expect(page.getByRole('heading', { name: 'Here\u2019s the work you do' })).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.obcount')).toContainText('6 kinds of work');
  await page.getByLabel('Add work Tend missed').fill('Daily cash forecast for Treasury');
  await page.getByLabel('Add work Tend missed').press('Enter');
  await btn(page, 'That\u2019s my work').click();
  await btn(page, 'See how it gets better').click();
  await btn(page, 'Try this morning\u2019s statement').click();
  await expect(page).toHaveURL(/\/chat\/[^/]+$/);
  await expect(page.getByRole('button', { name: 'Match the statement' })).toBeVisible();
  const chatUrl = new URL(page.url()).pathname;
  // Home: the statement is started, not reviewed, so the lesson stays and goes back to its chat.
  await page.getByRole('link', { name: 'Home' }).filter({ visible: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' }).filter({ visible: true })).toBeVisible();
  await expect(page.locator('[data-task="in-lark"] .state').filter({ visible: true })).toHaveText('Started');
  // Nothing is matched yet, so her progress hasn't moved (it used to count the started run: 20 min and a fuller ring).
  const prog = page.getByRole('region', { name: 'Your progress' }).filter({ visible: true });
  await expect(prog).toContainText('14 min');
  await expect(lesson).toContainText('Open a line\u2019s sources before you accept');
  await expect(lesson).toContainText('0 of 8');
  await expect(lesson.getByRole('link', { name: 'Open the Northbridge chat' })).toHaveAttribute('href', chatUrl);
  // Reviewed: the lesson moves on, as the story has it.
  await lesson.getByRole('link', { name: 'Open the Northbridge chat' }).click();
  await btn(page, 'Match the statement').click();
  await page.locator('.review').filter({ visible: true }).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Nothing needed changing. Saved as an answer.')).toBeVisible();
  await page.getByRole('link', { name: 'Home' }).filter({ visible: true }).first().click();
  await expect(lesson).toContainText('Ask Tend about a break in chat');
  await expect(lesson).toContainText('1 of 8');
  await expect(prog).toContainText('20 min');
  // Back to setup: the scan counts the work she added.
  await page.goto('/onboarding');
  await btn(page, 'Show me my work').click();
  await btn(page, 'Look through my last 30 days').click();
  await expect(page.getByRole('heading', { name: 'Here\u2019s the work you do' })).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.obcount')).toContainText('7 kinds of work');
  await expect(page.locator('.obtile')).toHaveCount(7);
  await page.goto('/');
  await reset(page);
});

test('Position breaks: accepting "start as soon as a file arrives" turns on Prepare ahead; turning it on in Settings settles the suggestion', async ({ page }) => {
  await signIn(page);
  await reset(page);
  await page.goto('/workflows/position-breaks');
  await expect(page.getByRole('heading', { name: 'Position breaks', level: 1 })).toBeVisible();
  // Needs attention links to the suggestion once, not twice.
  const attn = page.getByRole('region', { name: 'Needs attention' });
  await expect(attn).toContainText('No problems in recent runs.');
  await expect(attn.getByRole('link', { name: 'Review 1 suggestion' })).toHaveCount(1);
  // Lantern says nothing is stuck, and still points at the suggestion rather than hiding it behind See what it learned.
  await page.getByRole('button', { name: /^Lantern/ }).click();
  const lan = page.getByRole('complementary', { name: 'Lantern' });
  await expect(lan).toContainText('Nothing is stuck');
  await expect(lan).toContainText('1 suggestion waits for your review.');
  await expect(lan.getByRole('link', { name: 'Review 1 suggestion' })).toHaveAttribute('href', '/workflows/position-breaks?tab=improve');
  await expect(lan.getByRole('link', { name: 'See what it learned' })).toHaveCount(0);
  await lan.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('tab', { name: 'Improve' }).click();
  const sug = page.locator('[data-suggestion="w-stmt"]').filter({ visible: true });
  await sug.getByRole('button', { name: 'Accept' }).click();
  await expect(sug.getByRole('status')).toHaveText('Prepare ahead is on: Tend starts the match as soon as a position file arrives, up to your review.');
  await page.getByRole('tab', { name: 'Settings' }).click();
  const prep = page.getByRole('switch', { name: 'Prepare ahead' });
  await expect(prep).toHaveAttribute('aria-checked', 'true');
  // The other way round: Prepare ahead turned on by hand leaves nothing to accept.
  await page.goto('/');
  await reset(page);
  await page.goto('/workflows/position-breaks?tab=settings');
  await page.getByRole('switch', { name: 'Prepare ahead' }).click();
  await expect(page.getByRole('switch', { name: 'Prepare ahead' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('tab', { name: 'Improve' }).click();
  await expect(page.locator('[data-suggestion="w-stmt"]').filter({ visible: true }).getByRole('status')).toHaveText('Already on: you turned on Prepare ahead in Settings.');
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByRole('region', { name: 'Needs attention' }).filter({ visible: true })).toContainText('Nothing right now.');
  await page.getByRole('button', { name: /^Lantern/ }).click();
  await expect(page.getByRole('complementary', { name: 'Lantern' }).getByRole('link', { name: 'See what it learned' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Lantern' })).not.toContainText('suggestion');
  await page.goto('/');
  await reset(page);
});

test('Wednesday: the 07:30 rule from Settings settles the night\u2019s "Wait until 07:30" suggestion, and the page stops offering it', async ({ page }) => {
  await signIn(page);
  await reset(page);
  const night = page.getByRole('dialog', { name: 'Next day' });
  for (const day of ['Tuesday', 'Wednesday']) {
    await expect(page.getByRole('button', { name: 'Reset', exact: true }).filter({ visible: true })).toBeEnabled();
    await btn(page, 'Next day').click();
    await night.getByRole('button', { name: `Start ${day}` }).click({ timeout: 20000 });
    await expect(page.getByRole('heading', { name: /Morning, Sarah/ }).filter({ visible: true })).toBeVisible();
  }
  await page.goto('/workflows/daily-cash-breaks?tab=settings');
  const rules = page.getByRole('region', { name: 'Input rules' }).filter({ visible: true });
  await expect(rules).toContainText('Suggested from your runs');
  await rules.getByRole('button', { name: 'Add this rule' }).click();
  // The rule reads as a rule, without the reason it was suggested.
  await expect(rules.getByRole('switch', { name: 'Wait until 07:30 for the EUR statement' })).toHaveAttribute('aria-checked', 'true');
  await expect(rules).not.toContainText('Suggested from your runs');
  // The Improve tab's suggestion to do the same is settled, not left with Accept (it used to offer it again).
  await page.getByRole('tab', { name: 'Improve' }).click();
  const sug = page.locator('[data-suggestion="w-ts"]').filter({ visible: true });
  await expect(sug.getByRole('status')).toHaveText('Already on: your 07:30 input rule waits for the EUR statement.');
  await expect(sug.getByRole('button', { name: 'Accept' })).toHaveCount(0);
  // Settled by the rule, not accepted: the EUR statement stays an input for EUR lines, not a required one.
  await expect(page.locator('.inchip', { hasText: 'EUR statement' }).filter({ visible: true })).toContainText('For EUR lines');
  // Lantern counts one suggestion (the Treasury step) and no longer offers the rule.
  await page.getByRole('button', { name: /^Lantern/ }).click();
  const lan = page.getByRole('complementary', { name: 'Lantern' });
  await expect(lan).toContainText('1 suggestion waits for your review.');
  await expect(lan.getByRole('link', { name: 'Add the 07:30 input rule' })).toHaveCount(0);
  await page.goto('/');
  await reset(page);
});

test('Phone: Start Tuesday closes the menu, so the new morning is in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  const sideLink = page.locator('.side').getByRole('link', { name: 'Workflows' });
  const menuBtn = page.getByRole('button', { name: 'Open menu' });
  // Reset lives in the menu; it ends in a redirect, which closes it.
  await menuBtn.click();
  await expect(sideLink).toBeInViewport();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(sideLink).not.toBeInViewport({ timeout: 15000 });
  await expect(page.getByText('Northbridge Custody: Fund A cash statement').first()).toBeAttached();
  await expect(page.getByRole('heading', { name: 'Good morning, Sarah' }).filter({ visible: true })).toBeInViewport();
  // Next day: the overlay opens from the menu; Start Tuesday closes both. It used to leave the menu over Tuesday's Home.
  await menuBtn.click();
  await btn(page, 'Next day').click();
  const night = page.getByRole('dialog', { name: 'Next day' });
  await expect(night.getByRole('heading', { name: 'Monday night' })).toBeVisible({ timeout: 15000 });
  await night.getByRole('button', { name: 'Start Tuesday' }).click({ timeout: 15000 });
  await expect(page.locator('.top')).toContainText('Sarah, Tuesday');
  await expect(sideLink).not.toBeInViewport();
  await expect(page.getByRole('heading', { name: /Morning, Sarah/ }).filter({ visible: true })).toBeInViewport();
  // Focus doesn't stay on a button in the closed menu, off screen.
  await expect(menuBtn).toBeFocused();
  // Back to Monday for whoever comes next.
  await menuBtn.click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.locator('.top')).toContainText('Sarah, Monday', { timeout: 15000 });
  await expect(sideLink).not.toBeInViewport();
});

// Setup's own example used to be the work Tend had spotted, and typing it added a second, empty workflow beside the spotted one.
// Here because a page test dismisses the spotted suggestion; it never finishes setup, so nothing changes.
test('Setup: typing work Tend already spotted says where it is instead of adding it again', async ({ page }) => {
  await signIn(page);
  await reset(page);
  await page.goto('/onboarding');
  await page.getByRole('button', { name: 'Show me my work' }).click();
  await page.getByRole('button', { name: 'Look through my last 30 days' }).click();
  await expect(page.getByRole('heading', { name: 'Here\u2019s the work you do' })).toBeVisible({ timeout: 10000 });
  const box = page.getByLabel('Add work Tend missed');
  await expect(box).toHaveAttribute('placeholder', 'Something missing? e.g. the daily cash forecast for Treasury');
  await box.fill('settlement instruction changes');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Tend spotted Settlement instruction changes too. It\u2019s on your map as spotted work, and Workflows has a draft of its steps for you to set up.')).toBeVisible();
  await expect(page.locator('.obtile', { hasText: 'Settlement instruction changes' })).toHaveCount(0);
  await expect(page.getByLabel('Add work Tend missed')).toHaveValue('');
});


test('Tuesday with only the flag: the night suggests the Treasury fix as v1.4, and every screen says that is what it learned', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await reset(page);
  await page.locator('[data-task="in-lark"] .qrowact button').click();
  await btn(page, 'Match the statement').click();
  await page.locator('.review').filter({ visible: true }).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByText('Nothing needed changing. Saved as an answer.')).toBeVisible();
  const night = page.getByRole('dialog', { name: 'Next day' });
  await btn(page, 'Next day').click();
  await night.getByRole('button', { name: 'Start Tuesday' }).click({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: /Morning, Sarah/ })).toBeVisible();
  // Halden: she flags the instruction change and leaves the FX line as Tend had it.
  await page.locator('[data-task="in-corv"] .qrowact button').filter({ visible: true }).click();
  await btn(page, 'Match the statement').click();
  const review = page.locator('.review').filter({ visible: true });
  await review.locator('[data-check="ssi"] .flagbtn').click();
  await page.locator('.menu').filter({ visible: true }).getByRole('menuitem', { name: 'Should have escalated' }).click();
  await expect(review.locator('[data-check="ssi"] .flagbtn.on')).toBeVisible();
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.locator('.wrapcard').filter({ visible: true })).toBeVisible();
  // Until run 92 the mock took v1.4 to mean the FX fee, so her flag's fix failed its own saved answer and was held.
  await btn(page, 'Next day').click();
  await expect(night.getByText('All still right. Suggested to Sarah as v1.4')).toBeVisible({ timeout: 15000 });
  await night.getByRole('button', { name: 'Start Wednesday' }).click({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: /Morning, Sarah/ }).filter({ visible: true })).toBeVisible();
  const fix = page.locator('.ritem', { hasText: 'Send changed settlement instructions to Treasury' });
  await fix.getByRole('button', { name: 'Accept' }).click();
  await expect(fix).toContainText('Applied as v1.4. The Halden statement was re-run and the instruction change went to Treasury.');
  await fix.getByRole('link', { name: 'See it' }).click();
  await expect(page.locator('.esccard').filter({ visible: true })).toContainText('Routed to Treasury');
  // The workflow page and the skill page name the Treasury lesson at v1.4 and don't claim the FX fee she never taught.
  await page.goto('/workflows/nda?tab=settings');
  await expect(page.getByRole('region', { name: 'Rules', exact: true }).filter({ visible: true })).toContainText('Changed settlement instructions go to Treasury to verify (from v1.4)');
  await expect(page.locator('.newmark', { hasText: 'checks for an FX fee' })).toHaveCount(0);
  await page.goto('/skills/match-and-explain-cash-breaks');
  await expect(page.locator('.pagehead .skillchip')).toHaveText('v1.4');
  await expect(page.locator('.wrap p').first()).toContainText('Changed settlement instructions go to Treasury to verify first.');
  await expect(page.locator('.wrap p').first()).not.toContainText('FX fee');
});
