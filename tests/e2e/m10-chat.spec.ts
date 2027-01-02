import { test, expect, type Page } from './fixtures';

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

test('a message sent while Tend is still answering waits in the box, then goes after the answer', async ({ page }) => {
  await asMike(page);
  // Hold the first answer back so there's time to type while it's being written.
  let held = false;
  await page.route('**/api/chat/*/reply', async (route) => {
    if (!held) { held = true; await new Promise((r) => setTimeout(r, 2500)); }
    await route.continue();
  });
  await page.goto('/chat');
  const box = page.locator('#composer-input').filter({ visible: true });
  await box.fill('what can you help me with?');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/chat\/c/);
  await expect(page.locator('.a.live')).toBeVisible();
  await box.fill('Summarise where this stands');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Tend is still answering. Send this when the answer is done, or press Stop.' })).toBeVisible();
  await expect(box).toHaveValue('Summarise where this stands');
  await expect(page.getByRole('button', { name: 'Send' }).filter({ visible: true })).toBeDisabled();
  await expect(page.locator('.u')).toHaveCount(1);
  // The answer arrives; the note goes and the message sends in order.
  await expect(page.locator('.a.reply')).toHaveCount(1, { timeout: 15000 });
  await expect(page.getByText('Tend is still answering')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('.a.reply')).toHaveCount(2, { timeout: 15000 });
  const order = await page.locator('.msgs > .u, .msgs > .a.reply').evaluateAll((els) => els.map((e) => (e.classList.contains('u') ? 'you' : 'tend')));
  expect(order).toEqual(['you', 'tend', 'you', 'tend']);
  await expect(page.locator('.a.reply').last()).toContainText('Nothing has run in this chat yet');
});

test('a reply that fails says so, and Ask again answers the same question', async ({ page }) => {
  await asMike(page);
  // The first answer fails the way an overloaded model does (mock mode only); Ask again goes through.
  let failed = false;
  await page.route('**/api/chat/*/reply', async (route) => {
    if (!failed) { failed = true; await route.continue({ headers: { ...route.request().headers(), 'x-mock-reply': 'fail' } }); }
    else await route.continue();
  });
  await page.goto('/chat');
  await page.locator('#composer-input').filter({ visible: true }).fill('Summarise where this stands');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/chat\/c/);
  const err = page.getByRole('alert').filter({ hasText: 'I couldn\u2019t answer that just now.' });
  await expect(err).toBeVisible({ timeout: 15000 });
  await err.getByRole('button', { name: 'Ask again' }).click();
  await expect(page.locator('.a.reply').last()).toContainText('Nothing has run in this chat yet', { timeout: 15000 });
  await expect(page.locator('.errreply')).toHaveCount(0);
  await expect(page.locator('.a.live')).toHaveCount(0);
  await expect(page.locator('.u')).toHaveCount(1);
});

test('a reply whose connection drops says so, and Ask again answers it', async ({ page }) => {
  await asMike(page);
  // The first request never reaches the server (a dropped connection on a phone, say).
  let dropped = false;
  await page.route('**/api/chat/*/reply', async (route) => {
    if (!dropped) { dropped = true; await route.abort('connectionreset'); }
    else await route.continue();
  });
  await page.goto('/chat');
  await page.locator('#composer-input').filter({ visible: true }).fill('Summarise where this stands');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/chat\/c/);
  const lost = page.getByRole('alert').filter({ hasText: 'The answer didn\u2019t arrive' });
  await expect(lost).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0);
  await lost.getByRole('button', { name: 'Ask again' }).click();
  await expect(page.locator('.a.reply').last()).toContainText('Nothing has run in this chat yet', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0);
  await expect(page.locator('.u')).toHaveCount(1);
});

test('a run with nothing open suggests the explained lines; "my last runs" reads them with the tool', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Halden_Prime/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toContainText('0 open');
  await page.locator('#composer-input').filter({ visible: true }).fill('What still needs my decision?');
  await page.keyboard.press('Enter');
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('then Accept', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0);
  const sugg = reply.getByRole('group', { name: 'Suggested questions' });
  await expect(sugg.getByRole('button')).toHaveText(['What was explained, and why?', 'Summarise where this stands']);
  await sugg.getByRole('button', { name: 'What was explained, and why?' }).click();
  await expect(page.locator('.a.reply').last()).toContainText(/lines? (is|are) explained/, { timeout: 15000 });

  // In a new chat, the suggested "What did my last runs find?" reads the runs, as the live model would, and lists them.
  await expect(page.locator('.a.live')).toHaveCount(0);
  await page.goto('/chat');
  await page.locator('#composer-input').filter({ visible: true }).fill('hi, where do I start?');
  await page.keyboard.press('Enter');
  const first = page.locator('.a.reply').last();
  await expect(first.getByRole('group', { name: 'Suggested questions' })).toBeVisible({ timeout: 15000 });
  await first.getByRole('button', { name: 'What did my last runs find?' }).click();
  const runs = page.locator('.a.reply').last();
  await expect(runs).toContainText('newest first', { timeout: 15000 });
  await expect(runs).toContainText('Halden Prime');
  await expect(runs).toContainText('Read your recent runs');
});

test('Lantern opened by hand offers the run\u2019s next step: the review, then the draft', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toHaveText('9 matched, 2 explained, 1 open');
  await page.locator('.chathead .lanbtn').filter({ visible: true }).click();
  const lan = page.getByRole('complementary', { name: 'Lantern' });
  // Waiting for her review: the first button takes her to the first line to check.
  await lan.getByRole('button', { name: 'Go to the review' }).click();
  await expect(page.locator('.review .st.red, .review .st.amber').first()).toBeFocused();
  // Left open while she accepts, Lantern follows the run: the draft is next, and its button writes it.
  await page.locator('.review').getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(lan).toContainText('You reviewed it. Next step: draft custodian queries.');
  await lan.getByRole('button', { name: 'Draft a custodian query' }).click();
  await expect(page.locator('.formcard', { hasText: 'Hi Ravi' })).toBeVisible();
  await expect(lan).toContainText('This run finished. Nothing is stuck.');
  await expect(lan.getByRole('button', { name: 'Draft a custodian query' })).toHaveCount(0);
});

test('an action on a chat that\u2019s gone (reset or switched away elsewhere) shows "That page isn\u2019t here", not an error', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toBeVisible();
  // Another tab switches to Sarah: this chat isn't hers, as if a reset had removed it. The open page acts on it anyway.
  await page.context().addCookies([{ name: 'tend_persona', value: 'sarah', url: new URL(page.url()).origin }]);
  await page.locator('.review').getByRole('button', { name: 'Keep this right' }).click();
  await expect(page.getByRole('heading', { name: 'That page isn\u2019t here' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to Home' })).toBeVisible();
});

test('after a skill answers on its own, follow-ups ask about that answer and the summary names its next step', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Run a workflow or pick a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /^Match position breaks Compare/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await expect(page.getByText('The file lists 86 positions')).toBeVisible();
  await page.locator('#composer-input').filter({ visible: true }).fill('What\u2019s left?');
  await page.keyboard.press('Enter');
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('Next: Draft a custodian query.', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0);
  // Not "What can Tend do for cash breaks?": the chat already has an answer to ask about.
  await expect(reply.getByRole('group', { name: 'Suggested questions' }).getByRole('button')).toHaveText(['Summarise where this stands', 'What did my last runs find?']);
  // Marked not right, the answer is no longer summed up as correct with a next step built on it.
  await page.getByRole('button', { name: 'Not right' }).filter({ visible: true }).click();
  await expect(page.locator('.pill', { hasText: 'Noted as not right' }).filter({ visible: true })).toBeVisible();
  await reply.getByRole('button', { name: 'Summarise where this stands' }).click();
  const after = page.locator('.a.reply').last();
  await expect(after).toContainText('You marked this answer as not right, so check it against the source yourself', { timeout: 15000 });
  await expect(after).not.toContainText('Next:');
  // "My last runs" lists the answer she just got (it isn't a run), with what she said about it.
  await expect(page.locator('.a.live')).toHaveCount(0);
  await page.locator('#composer-input').filter({ visible: true }).fill('What did my last runs find?');
  await page.keyboard.press('Enter');
  const runs = page.locator('.a.reply').last();
  await expect(runs).toContainText('Read your recent runs', { timeout: 15000 });
  await expect(runs).toContainText('Northbridge positions, Fund A (Monday, Match position breaks): You marked this answer not right');
});

test('Lantern beside a single skill\u2019s answer says it waits for her, goes to its Accept, and follows Accept and Not right', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Run a workflow or pick a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /^Match position breaks Compare/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await expect(page.getByText('The file lists 86 positions')).toBeVisible();
  await page.locator('.chathead .lanbtn').filter({ visible: true }).click();
  const lan = page.getByRole('complementary', { name: 'Lantern' });
  // Not the general panel ("Lantern explains what Tend is doing"): what this answer is and what it waits for.
  await expect(lan).toContainText('\u201cNorthbridge positions, Fund A\u201d is an answer from Match position breaks');
  await expect(lan).not.toContainText('Lantern explains what Tend is doing');
  await lan.getByRole('button', { name: 'Go to the answer' }).click();
  const answer = page.locator('[data-answer]').last();
  await expect(answer.getByRole('button', { name: 'Accept' })).toBeFocused();
  // Left open, it follows Accept, then the next step's draft, then Not right on the draft.
  await answer.getByRole('button', { name: 'Accept' }).click();
  await expect(lan).toContainText('You accepted \u201cNorthbridge positions, Fund A\u201d. Nothing here is waiting for you. Next, Tend can draft a custodian query from it.');
  await expect(lan.getByRole('button', { name: 'Go to the answer' })).toHaveCount(0);
  await answer.getByRole('button', { name: 'Next: Draft a custodian query' }).click();
  await expect(lan).toContainText('\u201cDraft query to Northbridge\u201d is a draft from Draft a custodian query. Nothing has been sent.');
  await page.locator('[data-answer]').last().getByRole('button', { name: 'Not right' }).click();
  await expect(lan).toContainText('You marked \u201cDraft query to Northbridge\u201d not right, so don\u2019t send it as it is.');
  await lan.getByRole('button', { name: 'Ask Tend about this answer' }).click();
  await expect(page.locator('.a').last()).toContainText('Ask me anything about this answer in the message box below');
});

test('Lantern beside the statement\u2019s questions says nothing is matched yet, goes to the questions, and follows Match the statement', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: 'Match the statement' })).toBeVisible();
  await page.locator('.chathead .lanbtn').filter({ visible: true }).click();
  const lan = page.getByRole('complementary', { name: 'Lantern' });
  // Not the general panel: what Tend has done and what it waits for.
  await expect(lan).toContainText('Tend read Northbridge_FundA_USD_Cash_2026-12-07.pdf and checked its inputs. Nothing has been matched yet');
  await expect(lan).toContainText('then press Match the statement.');
  await expect(lan).not.toContainText('Lantern explains what Tend is doing');
  await lan.getByRole('button', { name: 'Go to the questions' }).click();
  await expect(page.locator('[data-form]').last().locator('select').first()).toBeFocused();
  // Left open, it follows the match.
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(lan).toContainText('Tend has matched it. It\u2019s waiting for your review.');
  await expect(lan.getByRole('button', { name: 'Go to the review' })).toBeVisible();
});

test('"How do I start?" beside the statement\u2019s questions says where it stands and goes to them, not "type @" and Home', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: 'Match the statement' })).toBeVisible();
  await page.locator('#composer-input').filter({ visible: true }).fill('How do I start?');
  await page.keyboard.press('Enter');
  const lan = page.getByRole('complementary', { name: 'Lantern' });
  await expect(lan).toContainText('You asked how to run this. Tend read Northbridge_FundA_USD_Cash_2026-12-07.pdf and checked its inputs.');
  await expect(lan).not.toContainText('type @');
  await expect(lan.getByRole('link', { name: 'Go to Home' })).toHaveCount(0);
  // Lantern answered, so the model doesn't answer on top of it.
  await expect(page.locator('.a.reply')).toHaveCount(0);
  await lan.getByRole('button', { name: 'Go to the questions' }).click();
  await expect(page.locator('[data-form]').last().locator('select').first()).toBeFocused();
  // Left open, it follows the match.
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(lan).toContainText('Tend has matched it. It\u2019s waiting for your review.');
  await expect(lan.getByRole('button', { name: 'Go to the review' })).toBeVisible();
});

test('before the match, follow-ups ask about the statement\u2019s questions and the summary says nothing is matched yet', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: 'Match the statement' })).toBeVisible();
  await page.locator('#composer-input').filter({ visible: true }).fill('What does this statement show?');
  await page.keyboard.press('Enter');
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('press Match the statement to match it to the ledger', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0);
  const sugg = reply.getByRole('group', { name: 'Suggested questions' });
  // Daily cash breaks is already running on it, so it isn't asked which workflow fits.
  await expect(sugg.getByRole('button')).toHaveText(['Why does Tend ask these questions?', 'Summarise where this stands']);
  await sugg.getByRole('button', { name: 'Summarise where this stands' }).click();
  await expect(page.locator('.a.reply').last()).toContainText('Nothing has been matched yet: it\u2019s waiting for you to confirm', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0);
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toHaveText('9 matched, 2 explained, 1 open');
});

test('a typed ask for the custodian query is answered before Accept and shows the draft after', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: 'Match the statement' })).toBeVisible();
  // Before the match: an answer, not her message with nothing under it.
  await page.locator('#composer-input').filter({ visible: true }).fill('Draft the custodian query');
  await page.keyboard.press('Enter');
  await expect(page.locator('.a.reply').last()).toContainText('Not yet: nothing is matched.', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0);
  await page.getByRole('button', { name: 'Match the statement' }).click();
  const review = page.locator('.review');
  await expect(review.locator('.count')).toHaveText('9 matched, 2 explained, 1 open');
  await page.locator('#composer-input').filter({ visible: true }).fill('Can you draft the query now?');
  await page.keyboard.press('Enter');
  await expect(page.locator('.a.reply').last()).toContainText('After you accept the review.', { timeout: 15000 });
  await expect(page.locator('.a.live')).toHaveCount(0);
  await review.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Draft a custodian query' })).toBeVisible();
  // After Accept the typed ask does what the button does.
  await page.locator('#composer-input').filter({ visible: true }).fill('Draft the custodian query');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Draft query to Northbridge Custody. Not sent.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Draft a custodian query' })).toHaveCount(0);
});

test('"How can I trust the match?" gets Lantern on how Tend decides, and clearing in the ledger gets an answer, not Access', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.getByRole('button', { name: 'Attach, run a workflow or add a skill' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: /Northbridge_FundA_USD/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Send' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Match the statement' }).click();
  await expect(page.locator('.review .count')).toHaveText('9 matched, 2 explained, 1 open');
  await page.locator('#composer-input').filter({ visible: true }).fill('How can I trust the match?');
  await page.keyboard.press('Enter');
  const how = page.getByRole('complementary', { name: 'Lantern' });
  await expect(how).toContainText('You asked how Tend decides. Match and explain cash breaks checks each line against the fund ledger');
  await expect(how).toContainText('Open any line\u2019s sources in the review');
  await expect(how.getByRole('link', { name: 'See what Match and explain cash breaks is good at' })).toHaveAttribute('href', /^\/skills\//);
  // Lantern answered, so the model doesn't answer on top of it.
  await expect(page.locator('.a.reply')).toHaveCount(0);
  await page.locator('#composer-input').filter({ visible: true }).fill('How do I clear the breaks in the ledger?');
  await page.keyboard.press('Enter');
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('In your ledger system: Tend reads the ledger but never writes to it', { timeout: 15000 });
  await expect(reply).toContainText('keep the open line until Northbridge Custody answers your query');
  await expect(page.getByText('You asked about connecting a system')).toHaveCount(0);
});

test('"What version is live?" reads the skill and says which version every run uses', async ({ page }) => {
  await asMike(page);
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: /What\u2019s next/ })).toBeVisible();
  await page.locator('#composer-input').filter({ visible: true }).fill('What version of Match and explain cash breaks is live?');
  await page.keyboard.press('Enter');
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('Match and explain cash breaks is on v1.3: added the duplicate-entry check. Every run uses it.', { timeout: 15000 });
  await expect(reply).toContainText('Read the skill');
  await expect(reply).not.toContainText('I can explain the checks');
});

test('"What did Tend learn this week?" from Home lists the week\u2019s skill changes, not the general reply', async ({ page }) => {
  await asMike(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Mike/ })).toBeVisible();
  await page.locator('#composer-input').filter({ visible: true }).fill('What did Tend learn this week?');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/chat\/c/);
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('Read this week\u2019s skill changes', { timeout: 15000 });
  await expect(reply).toContainText(/No skill has changed this week yet|Learned this week|Nothing has gone live this week yet/);
  await expect(reply).not.toContainText('I can explain the checks');
});

test('Alex\u2019s chat from Home follows up about the team, and "Where do people get stuck?" answers with team totals', async ({ page }) => {
  await asMike(page);
  await page.context().addCookies([{ name: 'tend_persona', value: 'alex', url: new URL(page.url()).origin }]);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Alex/ })).toBeVisible();
  await page.locator('#composer-input').filter({ visible: true }).fill('Hello');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/chat\/c/);
  const sugg = page.locator('.a.reply').last().getByRole('group', { name: 'Suggested questions' });
  await expect(sugg.getByRole('button')).toHaveText(['Where do people get stuck?', 'What did Tend learn this week?'], { timeout: 15000 });
  await sugg.getByRole('button', { name: 'Where do people get stuck?' }).click();
  const reply = page.locator('.a.reply').last();
  await expect(reply).toContainText('Read where people get stuck', { timeout: 15000 });
  await expect(reply).toContainText('Across Operations this week, Lantern opened most for late or missing statements (14 people).');
  await expect(reply).toContainText('These are team totals');
  await expect(page.locator('.a.reply').last().getByRole('group', { name: 'Suggested questions' }).getByRole('button')).toHaveText(['What did Tend learn this week?']);
});
