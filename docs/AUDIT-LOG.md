# Audit log

The autopilot's memory (see `docs/AUTOPILOT.md`). Each hourly run reads the summary and the last five entries, then adds its own at the bottom.

## Summary

- Up to 29 Dec 2026 (built with Manish, PRs #1 to #44): M0 to M15 done; readable addresses; two-person switcher; run steps and Chase on Today; streamed chat with Stop and Ask again; harness caching and compaction (`docs/HARNESS.md`); Lantern audit and fixes (`docs/LANTERN-AUDIT.md`); Adoption rebuilt with live numbers and a measurement note; onboarding redesign; motion across the app.
- Tests at hand-over: 100 unit, 36 e2e (accessibility checks included).

## Recurring issues

- e2e: Next keeps the previous page mounted but hidden. Filter shared controls with `.filter({ visible: true })` and wait for the new page's heading.
- e2e: animated numbers render twice (visible copy plus a screen-reader copy), so `getByText` on a number needs `.first()`.
- Axe checks colour contrast mid-animation. Animate position, not opacity, on anything with text.
- Class names collide easily in the one big stylesheet (`.h3`, `.fname` were already taken). Prefix new classes by area.
- Duplicate answers: when Lantern answers a how-to, the chat model must not also answer.
- The night job archives every settled suggestion (`status: 'archived'`). Anything that counts accepted proposals must also count archived ones that were applied (`acceptedFixes` in `src/lib/stats.ts`), or numbers drop the next day.
- Chat follow-ups: suggestions must leave out questions already asked in the chat (`suggestionsFor` takes `asked`). Mock replies should answer every suggested question from the review, so e2e can follow a suggestion end to end.
- Copy that describes a future step ("your correction became a fix") must check the step has happened; the demo's Next day makes before and after easy to test.
- Seeded data and live data take different paths. Seeded runs carry `outcome` and `summary`; runs made in the demo carry only `status` and `state`. Any screen that reads seeded fields must also read live runs (`summariseRun` in `src/lib/run-summary.ts`), or it looks right on Monday morning and wrong after the first click.
- Two copies of the same made-up number drift apart (Alex's Home tiles in `src/app/(app)/page.tsx`, Adoption's in `adoption-client.tsx`). Grep both before changing either; sample team figures are Manish's call (see PROGRESS "Needs Manish").
- Live rates on a handful: use `share()` from `src/lib/stats.ts` ("1 of 1" under 5, "80% (4 of 5)" from 5), never a bare percentage.
- Onboarding: "Skip" must not finish setup (the Home card is the only way back to `/onboarding`). A stepped flow inside one `.scrollarea` keeps its scroll position between steps; scroll to the top on each step.
- Sticky on desktop means stuck on a phone: a `position: sticky` panel in a two-column layout must turn static where the grid becomes one column, or it covers everything below it. In scrolled screenshots, the same heading at the top of every shot is the tell; in e2e, `document.elementFromPoint` on the content proves nothing covers it.
- Tabs that start from a prop (`useState(initial)`) ignore later links to another tab on the same page. Read the tab from `useSearchParams()` and, on a click, `history.replaceState(null, '', url)`: pass `null`, because passing `history.state` makes Next skip its sync and `useSearchParams` never updates.
- Accessibility: the a11y test only covers the pages it lists, and Adoption wasn't one (44 chart cells broke a serious axe rule unseen). Add every new page or tab to `tests/e2e/m9-a11y.spec.ts`. A focusable element with `aria-label` needs a role that allows a name (`role="img"` for a chart cell). A broad `outline:none` on a container (`.cloud a`) also strips the ring from buttons inside it; scope it to the element that draws its own focus.
- Dead code from v1 lingers: whole components (the "This week with AI" panel) and a server action stayed after v2 replaced them, and a third of the stylesheet's classes matched nothing. `tests/unit/css-classes.test.ts` now fails on an unused class (add a pattern to its `DYNAMIC` list for names built in code, like `rk${n}`), and `tsc` fails on unused locals and parameters (prefix a needed-but-unused parameter with `_`). When removing a screen, remove its CSS and its helpers in `src/lib` too.
- Buttons that open a Home task (`TaskButton`) vanish once the task is opened (started tasks are hidden in `tasksFor`) or the day moves on (tasks belong to one day). Anything that points at a task needs somewhere else to go: the chat for its document, then a link (`lessonButton` in `src/lib/lessons.ts`).
- e2e: `reset()` in the story waits for Northbridge text that's already on Monday's Home, but `resetStory` ends with a redirect. Clicking Next day straight after it lets the redirect remount the page and wipe the overlay. Wait for the visible Reset button to be enabled again first.
- Today hides anything opened (`started_tasks`), so a statement left half done used to vanish from Home. Home now calls `tasksFor(..., { inProgress: true })`, which keeps a started task whose latest run (by `runs.task_id`) isn't done or failed, with `progress: { chatId, note }`. Anything that opens a task from Home (`TaskButton`, the lesson, the featured pick) must skip rows with `progress` and link to the chat; `openTask` also returns the open chat instead of starting a second run.
- Chat: the composer never knew a reply was streaming, so a second message sent mid-answer was saved before the answer (two questions, then two answers) and a second stream wrote into the same live bubble. `Composer` takes `busy` (the chat passes `waitingId && !live.done`): Enter keeps the text and says to wait or Stop. Anything else that adds a user message to a chat (suggestions already use `busy`) must check the same. To test it in e2e, hold the reply with `page.route('**/api/chat/*/reply', ...)`; mock answers finish in under a second.
- Seeded rows share one `createdAt` (one insert), so ordering them by time is random among ties. Order by a real key too (version, position).
- e2e chat: since the composer holds messages while an answer streams (#57), wait for `.a.live` to be gone before sending the next message, or the test flakes (CI's retry hides it).
- A panel that is fixed beside the page on wide screens and sits in the flow on narrow ones (chat Lantern below 1280 px) can be scrolled out of sight. A button that toggles it must check it's in view before closing it, and scroll to what it opens. Popover menus anchored `left:0` run off the right edge on a phone when their trigger sits at the right (the review's status pill); measure menus' bounding boxes against 390 px in audits.
- Lantern offers actions from fixed lists. Before offering one, check it isn't already done (a rule already on, a fix already applied), or Lantern suggests the thing that's causing the stop. Walk a second run after taking each Lantern action. The how-to answers too (`howTo` takes `waitRule`), and the text of "Ask Tend about this run".
- Lantern payloads are saved once and reopened later. Anything in them that describes the run (`happened` for `run_state`) goes stale as the run moves on; re-read the run on reopening. The Lantern button picks the open Lantern, else the latest, so reopening an older one must keep the button's open state right (`LanternButton` in `chat-client.tsx`).
- Live rates divide by what has been decided, not everything started: a run waiting for review or held by a rule is neither accepted nor turned down (`liveRuns` in `src/lib/stats.ts`). Check any new live rate with work left half done.
- Hard-coded Monday ids (`'in-lark'`, `day === 0`) look right in the Monday walk and break on later days: setup's "Try this morning's statement" went to Home on Tuesday to Thursday. Anything that means "today's statement" reads today's tasks (`statementToTry` in `src/lib/queries.ts`), and reuses an open chat. Grep for `day === 0` and literal task ids when auditing a later day.

## Ideas

Each names its user problem. Pick from here on a feature run (focus J).

- Sarah: a "since yesterday" line on Home: breaks that cleared overnight, queries that got replies.
- Sarah: keyboard-only review (J/K between findings, A to accept, E to change status).
- Sarah: show the cut-off (10:00) on Today with time left, and sort what's due first.
- Alex: a weekly digest view of where people got stuck (from Lantern and feedback causes), team totals only.
- Adoption: definitions versioned on the page (a small "definition changed" marker on charts).
- Lantern: cluster unanswered how-to questions into candidate topics (rules in mock mode).
- Harness: a tool eval in mock mode: a set of questions and the tool each should call, run in unit tests.
- Sarah: a run waiting for her (review or a draft's OK) could show in the workflow page's Needs attention with Open the chat. Today Needs attention lists only runs that needed a fix, including last week's that are already learned (v1.2), which need nothing from her. Lantern on that page now points at runs waiting for her (run 4); the Needs attention panel still needs Manish's call on whether it means "needs you now".
- Sarah: on Thursday with no correction all week, Next lesson is "Correct a result and say why" with no button (no Halden chat to go back to). Point it at a Thursday statement she can correct, if the story has one.
- Sarah: when the 07:30 rule holds a run, a "Match without the EUR lines this once" action in Lantern (the runner has no override yet; the run sits held until she runs it again).
- Adoption: onboarding's "Try this morning's statement" is a secondary button on the last screen; the spec puts the try before "It gets better", with "That's your first saved answer" after Accept. Worth a measured look (time to first result) if Manish wants the try earlier.
- Sarah: onboarding step 4 cards say "45 min, 9 min each time, from your last 30 days" from fixed numbers; tie them to the workflow's `timeBefore` / `timeWith` so the onboarding and the workflow page agree.
- Alex: on a phone, Adoption's heatmaps (Coverage by workflow, Who keeps using it) overlap their date and week labels and clip the last column. Rotate or thin the labels below about 500 px.
- Sarah: on a phone, Home's "Your work" map is too small to read and says "Point at a bubble", which a touch screen can't do. Open on Lanes below about 500 px, or say "Tap".
- Sarah: the Adoption-style tooltips (`data-tip`) on the workflow page and Home's work map read only on hover or focus; a screen reader gets the label but a phone gets nothing. Tap to show, if a phone audit finds it matters.
- Sarah: a half-done run on Today could show how long it has been waiting against the 10:00 cut-off ("Waiting for your review since 07:14"), once the cut-off idea is built.
- CI and local demos: in mock mode, five suggested questions get the generic "I can explain the checks" answer ("What do I do after sending the query?", "Which workflow fits this?", "What does this statement show?", "What can Tend do for cash breaks?", "What did my last runs find?"). Production is live, so only CI and local demos see it; give `mockReply` an answer for each (the doc's lines and the runs would need passing in).
- Sarah: queue a message typed while Tend answers and send it when the answer is done, instead of asking her to press Enter again, if a live check shows people type ahead often.
- Chat: after a run with 0 open lines, the suggested questions still offer "Why is anything marked open?" (seen on Halden). Suggestions could skip questions the review already answers with nothing.
- Alex: after Sarah forks the corporate action skill (Wednesday), Thursday's seeded task still says "Corporate action breaks: 6 asks, no skill" with Fork a skill. Swap it for "feature it" once the skill exists (as "Where people get stuck" now does), if Manish agrees the seed text can follow the story.
- Lantern: opened by hand on a run that's waiting for her, it could offer the next step itself ("Draft a custodian query", "Open the review") instead of only Ask and See the workflow.
- Sarah: on a phone the chat header takes about 200 px (title, workflow chip, stages, then Lantern on its own row), leaving about 530 px for the review. Put the Lantern button on the stages row, or let the header scroll away.
- Sarah: on a phone, the new-chat page's "Pick up today's work" cards put the action in two places (Match positions under the tags, Look it up on the right); Create a workflow's paste box is about 220 px wide in a 340 px card.

## Entries

### Run 0, 29 Dec 2026, 23:10 IST (set-up, by hand)
- Focus: none (the loop was set up).
- State: all checks green on `main`; production deployed.
- Open, needs Manish: approval actions (consent framework), Arize credentials, `ANTHROPIC_API_KEY` as a GitHub secret for the live eval.
- Not tried yet: streaming and prompt caching against the live model (only mock).
- Next focus: A (Home and Today), then follow the rotation.

### Run 1, 30 Dec 2026, 05:40 IST
- Focus: A (Home and Today), Sarah Monday to Thursday and Alex, desktop and phone, dark.
- Fixed (PR #46):
  - Bug: on Thursday "fixes you taught Tend" fell back to 0 and Next lesson went back to "Accept your first improvement" (2 of 8), though Sarah accepted v1.5 on Wednesday. The night archives accepted suggestions and Home only counted `accepted`. Now `acceptedFixes` also counts archived ones whose result says Applied. Hurts Sarah (progress goes backwards) and adoption (the learning loop looks undone).
  - Bug: on Tuesday, right after her correction, Next lesson said "Your correction became a fix ... re-tested" with a See the fix button, but the fix only exists after the night. Now it says the fix is drafted overnight and shows tomorrow, with no button; the fixes tile says "Your correction becomes a fix overnight", then "A fix from your correction is ready".
  - Polish: "Above your usual 24 min" at exactly 24 min now reads "Same as your usual".
  - Polish: the header said "3 things today" while Today said "5 items". Today now reads "3 for you, 2 waiting on others".
  - Polish: the waiting $1M break showed "Fund ledger, fund ledger"; the source tag drops a place that repeats the app name.
- Not a problem: "Northbridge positions, follow-up 1/2" on Tuesday and Wednesday is seed story data (the position file carried over), and the Northbridge statement on Wednesday is the next day's statement.
- Deferred: Thursday's Next lesson has no button (added to Ideas). Alex's Home looked right (team totals only).
- Learned: a full Monday to Thursday walk in one temporary spec (about 40 s) with a 2600 px tall viewport catches day-to-day regressions that single-day page tests miss; full-page screenshots don't work because the page scrolls inside `.scrollarea`. The full e2e takes about 3 minutes, so run it with a 10 minute timeout.
- Next focus: B (Chat and harness).

### Run 2, 30 Dec 2026, 01:17 IST
- Focus: B (Chat and harness), as Sarah in a new chat and in the Monday Northbridge chat, then as Mike; desktop dark, phone light.
- Fixed (PR in this branch):
  - Friction: after Sarah asked "Why is anything marked open?", the follow-ups under the answer offered the same question again. Suggestions now leave out anything already asked in the chat and fall back to "Summarise where this stands". Hurts Sarah (looks like Tend isn't listening) and adoption.
  - Polish: "lines 4 and 7" in a reply was one link that opened line 4 only. Each number is now its own link (the live model cites lines this way).
  - Mock: the suggested questions ("What still needs my decision?", "Why is anything marked open?", "Who should I query about it?") got the generic "I can explain the checks" answer. Mock now answers them from the review, citing lines, so CI and local runs show a real answer and the e2e can follow a suggestion.
  - Tests: unit for `suggestionsFor`, the line links (`renderToStaticMarkup`) and the mock answers; e2e in `m10-chat` as Mike (ask, open line 8 from the answer, follow a suggestion, check it isn't offered again).
- Deferred: Enter right after a reply finishes was swallowed once in a quick script (added to Ideas; check it by hand next time, it may be the script typing faster than a person).
- Not a problem: in mock, "remember that I prefer short answers" echoes "I'll remember that I prefer short answers" and "forget that" deleted an unrelated local memory. Both are the local stand-in and mock model; production uses Mem0 and Sonnet. Production is `LLM_MODE=live` (PROGRESS, health check), so mock replies only matter for CI and local demos.
- Learned: reply text fades in, so screenshots taken right after `.a.live` disappears can look empty; wait about 1.5 s. Page tests that chat as Mike save local memories from every question of 12+ characters; keep their words away from the ones `m7-tools` searches ("Northbridge", "statement", "sends") so its mock "forget" still deletes the right memory. Get the time with `TZ=Asia/Kolkata date` (run 1's time looks off).
- Next focus: C (Workflow page).

### Run 3, 30 Dec 2026, 03:05 IST
- Focus: C (Workflow page), as Sarah Monday to Thursday on Daily cash breaks (every tab), and Monday on the other five workflows; desktop dark, phone light.
- Fixed (PR in this branch):
  - Bug: every run made in the demo read "Waiting for your review" and "Ran well", even after Sarah accepted it, and Tuesday's Halden run (a line changed, a flag) still said "Ran well"; the counts said 2 needed a fix all week. Live runs had no saved summary and the page guessed from `status` alone. Now `summariseRun` reads the run's state: what was found, where the lines ended up, what she changed or flagged (quoted, with the line), whether a draft waits for her OK, inputs found or missing. Runs she corrected show as "Needed a fix" with "Your correction" in Needs attention; runs waiting for her show "Needs you" with a hollow marker and aren't counted as ran well. Each live run links to its chat (Open the chat). Hurts Sarah (the history she checks is wrong) and adoption (her corrections look ignored).
  - Polish: Steps, Time and What happened rows hide when empty in an opened run.
  - Tests: `tests/unit/run-summary.test.ts` (6); the story's Tuesday checks the Runs tab (Halden needed a fix, the flag, Open the chat, Northbridge reviewed).
- Deferred (next run's candidates, all polish):
  - Weekly aged-breaks review says "No runs yet" next to "1 of 1 this week with Tend"; Daily cash breaks says "6 of 10 this week" on Monday morning before anything ran. Coverage comes from the week stats, not runs. Check against Home's numbers (focus E).
  - Live runs are titled "Northbridge Custody statement"; the history says "Northbridge statement, Friday". Harmless, but the list reads as two kinds of thing.
- Not a problem: the Halden re-run on Wednesday still "Needs you" on Thursday; Sarah never reviewed it in the walk, so that's true.
- Learned: 49 page loads in one temporary spec took 6.7 minutes and hit the timeout (the first loads after a fresh build are slow); about 10 loads took 18 s. Keep audit specs short and aimed. Screens that look right on a fresh reset can be wrong one click later: always audit after doing the story's actions, not only after Reset.
- Next focus: D (Lantern).

### Run 4, 30 Dec 2026, 04:35 IST
- Focus: D (Lantern), as Sarah on Monday: Halden with the EUR statement missing, every Lantern action, a second Halden run after the 07:30 rule, Lantern on four workflow pages, and how-to questions; desktop dark, phone light.
- Fixed (PR in this branch):
  - Bug: after Sarah added the 07:30 rule from Lantern, the next Halden run was held by it and Lantern offered "Add a rule: wait until 07:30", the very rule holding it, with a why arguing for it. Now it says Tend is waiting as the rule asks, offers the EUR query, "Change or turn off the rule" and Ask; the why explains the wait. Ask names the rule. The run reads "Held by your input rule until the EUR statement arrives" on the workflow page. Hurts Sarah (Lantern contradicts itself at the moment she's stuck) and adoption.
  - Friction: Lantern on the workflow page said "Something needs you here" for last Thursday's run, already learned in v1.2, and ignored the two runs waiting for her. Now: open problem first, then "2 runs are waiting for you" with Open the chat, else "Nothing is stuck" with the last fix. Hurts Sarah.
  - Polish: how-to matching. "How do I stop it waiting for the EUR statement?" got "how to run work"; "Where can I see the fixes?" fell to the model; "Where is the Halden statement?" got "how to run work". Now rules (settings only, no add-rule offer), fix history, and the model.
  - Polish: "ran 1 times" reads "ran once"; "Add a rule" switches an existing rule back on if it's off.
  - Tests: unit for the held run's Lantern and Ask, the how-to topics, and the held run summary; a new story test at the end (reset, Halden, rule, Halden again, workflow page Lantern).
- Deferred: on a phone in light theme, the workflow page's Lantern panel opens with its top edge under the top bar (focus G). A "match without the EUR lines this once" action (added to Ideas: needs a runner override).
- Not a problem: "Checking the inputs" on the held run says the EUR statement is optional and it'll carry on, then the rule holds it. Both are true in order (the input is optional; the rule makes the run wait), and the reply below says so.
- Learned: in audit specs, `locator.innerText()` on an element that may not exist waits until the test timeout, even inside `.catch()`. Pass `{ timeout: 1000 }`. A temporary unit test that prints `howTo()` for a list of questions (via `process.stderr.write`, since vitest hides `console.log` from passing tests) checks topic matching in under a second.
- Next focus: E (Adoption): numbers that contradict each other, including the deferred "No runs yet" next to "1 of 1 this week with Tend" from run 3.

### Run 5, 30 Dec 2026, 05:06 IST
- Focus: E (Adoption), as Alex on Monday (Home and every Adoption tab) on a fresh reset, then after Sarah accepted Northbridge and asked a how-to question; desktop dark; then the carried-over workflow page contradiction from run 3.
- Fixed (PR in this branch):
  - Polish: the live tiles broke the page's own rule ("Show the denominator ... no percentage for fewer than 5"): one accepted run read "100% accepted (1)", one Lantern answer would read "100%". Now `share()` gives "1 of 1" under 5 and "80% (4 of 5)" from 5, for runs accepted, "Was this right?", Helped and Got the run through. Hurts Alex (a 100% from one run is the small-numbers trap the page warns about) and adoption (the measurement story loses credibility in the demo).
  - Polish: "0 for stuck runs, 1 how-to questions" now "0 stuck runs, 1 how-to question"; "1 workflow runs", "1 chat answers"; "— said Yes ... (0 answers)" reads "No answers to "Was this right?" yet".
  - Friction: Weekly aged-breaks review said "No runs yet" beside "1 of 1 this week with Tend", and Lantern said it "hasn't run yet", while the Workflows list said "Ran this week" (run 3's deferral). The band now says "Ran this week.", Recent runs says its runs show from the next one, Lantern says it ran with no open problems. Hurts Sarah (two screens disagree about whether her workflow ran).
  - Tests: unit for `share` and `plural`; story Monday checks "1 of 1 runs accepted" and "1 how-to question"; the workflow page test checks the aged-breaks band.
- Deferred to Manish (PROGRESS "Needs Manish"): Alex's Home and Adoption disagree on made-up team numbers: Operations has 41 people using Tend on Home but 24 eligible on Adoption's ladder; 13 workflows on their own across 9 people versus 4 trusted to run; 2.1 days from a flag to a fix versus 14 h. The spec says "41 of 63" for Operations. Which set is canonical is a demo decision.
- Not a problem: Daily cash breaks "6 of 10 this week" on Monday morning before any run. The week figures are seeded sample data (Home's progress and the story read the same base); changing it would change the demo. Alex's Home "Where people get stuck" (14 late statements) versus Adoption's live Lantern tab (0) on a fresh reset: Home is labelled team sample data, the tab is labelled Live.
- Learned: `getByRole('heading', { name: 'Adoption' })` also matches "The adoption ladder"; use `exact: true`. `.kpi` filtered by "Opened" also matches "Stuck runs accepted after Lantern opened". Each `npx playwright test` invocation starts its own server with a fresh in-memory PGlite, so a screenshot spec run separately starts from Monday's seed, not from what the last test did.
- Next focus: F (Onboarding and first use).

### Run 6, 30 Dec 2026, 06:20 IST
- Focus: F (Onboarding and first use), as Sarah from Monday's Home card through every step, Skip, back through the progress bar, and Try this morning's statement; desktop dark, phone light.
- Fixed (PR in this branch):
  - Bug: Skip for now marked Sarah as set up, so Home's "Set up Tend for your work" card vanished and nothing else links to setup. The spec says skip at any point and pick it up later from Home. Skip is now a link to Home that changes nothing, offered on every step before the last. Hurts adoption (a person who skips the first time never sees their work laid out).
  - Friction: on a phone each step opened where the last one was scrolled to (the next button sits below three cards), so "Tend can do part of it" and "It gets better" opened mid-page with the heading and progress off screen. Each step now starts at the top. Hurts adoption (first two minutes).
  - Polish: Corporate action breaks sat in "Now and then" saying "~1 a week"; it now shows "1 last month, 2 so far this month". The loop example said "Tuesday: Tend called ..." on Monday's setup; it now reads "For example, Tend calls ...". Step 4's button said "Set up my workflows" but only moved to the next screen; it says "See how it gets better". On a phone the current step's label clipped mid-word ("5It gets bett"); the progress shows numbers only there, since the heading names the step.
  - Tests: story checks the Now and then tile and the renamed button; a new phone test checks each step opens at its heading and that Skip leaves setup on Home.
- Not a problem: "6 kinds of work" while the spec says 8: the spec counts the two spotted kinds, which show on the Workflows page as suggestions, not on the reveal. "Try this morning's statement" opens the Northbridge chat on Monday as the story expects. Mike and Alex are seeded as set up, so only Sarah sees onboarding; Alex's one-screen onboarding from the spec isn't built (a product call, not a bug).
- Learned: the phone menu hides Reset, so an audit spec on a phone can't click it (the click waits for the whole timeout); reset on desktop first or skip it. Renaming a button breaks the audit spec too: run it once more after the change before reading the new screenshots.
- Next focus: G (Phone and light theme), including run 4's deferred Lantern panel opening under the top bar on the workflow page.

### Run 7, 30 Dec 2026, 07:06 IST
- Focus: G (phone and light theme), as Sarah on Monday (Home, menu, Workflows, the Daily cash breaks page on each tab, skill page, Access, onboarding, Northbridge from Home, Halden from + with Lantern) and as Alex (Home, every Adoption tab), at 390 px in light theme; then the fix in dark and on desktop.
- Fixed (PR in this branch):
  - Bug: on a phone (any window under 980 px) the workflow page's steps panel stayed stuck to the top, so Overview, Runs, Improve and Settings scrolled underneath it and couldn't be read. `.wfdmain` was sticky with no breakpoint; it's now static in one column. Hurts Sarah (on a phone she can't see her runs, rules or suggestions).
  - Bug: links to another tab on the same workflow page (Lantern's "See the runs" and "Inputs and rules for this workflow", Needs attention's "Review 2 suggestions") changed the address but left the page on Overview, on desktop too. The tabs now follow `?tab=`, and a tab picked by hand goes into the address, so it stays on reload. Hurts Sarah (Lantern's next step does nothing) and adoption.
  - Friction: on a phone, links to a tab (Lantern's "Change or turn off the rule", the Open Settings lesson) opened the page at the top, about 2,400 px above the tabs. When a link names a tab and the tabs are below the fold, the page now jumps to them. Hurts Sarah.
  - Tests: `m1-pages` follows "See the runs" from Lantern twice (once after picking Overview by hand), picks Settings and reloads; a new phone test opens `?tab=settings`, checks the rules are in view and nothing covers them; the story follows "Change or turn off the rule" to the rule's switch.
- Deferred (polish, added to Ideas): Adoption's heatmaps on a phone (labels overlap, last column clipped); Home's "Your work" map unreadable on a phone and asks to "Point at a bubble"; the + menu touching the right edge; tab rows that scroll sideways cut a label mid-word ("L", "Suggest") with no hint that there's more.
- Not a problem: run 4's "workflow Lantern opens under the top bar" didn't happen at the top of the page in light theme; it likely came from the stuck steps panel. Check again on a scrolled page next time. Access has the same `useState(initial tab)` pattern, but it's only reached from other pages, so it always mounts fresh.
- Learned: walking a phone page at several scroll positions (760 px apart) found a bug no test or earlier run saw: the same panel at the top of every shot. Light theme had no contrast or colour issues on the pages walked. The first phone shot after the fix looked layered too; that was the same sticky panel, not a paint glitch. Check the cause before blaming the screenshot.
- Next focus: H (copy and accessibility).


### Run 8, 30 Dec 2026, 08:05 IST
- Focus: H (copy and accessibility). Axe at every impact (WCAG 2.1 A/AA and best practice) on 11 pages as Sarah and 6 as Alex, dark and light, Lantern open; a keyboard walk (Tab through each page, flag any stop with no visible ring) on 16 pages and a chat with a review; a grep for exclamation marks and title case in UI strings.
- Fixed (PR in this branch):
  - Bug (serious axe): Alex's Adoption charts (ladder segments, coverage and return heatmaps, 44 and 35 cells) were focusable with an `aria-label` on a plain `<i>`/`<span>`, which screen readers ignore, so tabbing through the charts read nothing. Each cell now has `role="img"`. Hurts Alex. Adoption wasn't in the a11y test, which is why it slipped through.
  - Bug (focus visible): the message box, Sarah's main way to ask Tend anything on Home and in every chat, showed no focus at all (`outline:none` on the textarea, nothing on the box). The box's border turns violet while the textarea has focus. Hurts Sarah and adoption (the "ask" entry point is invisible to keyboard users).
  - Bug (focus visible): Add work on Home had no focus ring; `.cloud a{outline:none}` (meant for the map's bubbles, which draw their own) caught it too. Now scoped to the SVG's links.
  - Polish: Home had two unnamed complementary landmarks (sidebar and the right rail); they're named "Sidebar" and "Lessons and suggestions". The new-chat page jumped from h1 to h3; its section headings are h2. Adoption's Quality table had an empty last header; it's named Status for screen readers.
  - Tests: `m9-a11y` now covers the workflow Runs tab, every Adoption tab (dark and light, as Alex), a rule check for landmarks, heading order and table headers on Home, chat and Quality, and a keyboard test that the composer and Add work show focus.
- Not a problem: the Workflows list rows' name links have no outline of their own; the row draws it (`.wfrow:has(.wfr-name:focus-visible)`). The map's bubbles show focus by thickening their violet edge. No exclamation marks or title-case buttons in UI strings. Light theme had no contrast violations on the pages checked.
- Learned: axe with `best-practice` and all impacts finds landmark and heading issues the serious-only CI check skips; a temporary spec writing violations to a file covers 17 pages in under a minute. A keyboard walk that reads `getComputedStyle(document.activeElement)` for outline or box-shadow finds missing rings fast, but it can't see rings drawn by a parent (`:has`) or by SVG strokes; screenshot those before calling them bugs.
- Next focus: I (code health).

### Run 9, 30 Dec 2026, 09:05 IST
- Focus: I (code health). Typecheck and lint were clean and unit tests fast (each file about 2 s; the 41 s total is PGlite set-up across 13 files in parallel). Looked for unused exports, unimported files, uncalled server actions, unused locals (`tsc --noUnusedLocals`) and stylesheet classes no source string mentions.
- Fixed (PR in this branch):
  - Dead code: `src/components/impact.tsx` (v1 "This week with AI") was imported nowhere; its `impact()`, `PEERS`, `PEER_MEDIAN`, `PEER_MAX`, `barHeight` in `stats.ts` and 5 unit tests went with it.
  - Dead endpoint: the `replyAction` server action had no caller since replies stream through `/api/chat/[id]/reply`, and its comment still said the chat page calls it. Server actions are reachable endpoints, so unused ones are surface area, not just clutter.
  - Dead CSS: 78 classes (about 215 rules, `tend.css` from 1,281 to 1,061 lines): v1 workflow cards (`wfcard`, `wfstep`, `wfchain` ...), the old onboarding steps (`obs`, `obskill`, `obloop`), suggestion cards (`sug*`), `kv`, `legend`, `dots` and others. Selector lists that mixed live and dead classes kept the live ones.
  - Guards: `noUnusedLocals` and `noUnusedParameters` in `tsconfig.json` (one unused regex callback parameter fixed); `tests/unit/css-classes.test.ts` fails on any unused class.
  - Helps adoption indirectly: every later run (and Manish) changes the app faster and with less risk of class collisions or editing dead code by mistake.
- Not a problem: about 50 exports are used only in their own file or only by tests (`withRule`, `howTo`, `scrub` ...). They're exported for unit tests or as types; leave them. `assistantSystem` is only used by a test but joins the two real prompt halves, so it checks what the model sees.
- Learned: to prove CSS is dead without a visual diff, a temporary Playwright fixture (all specs importing `test` from a `zz-test.ts` that extends it with an auto fixture) can add an init script with a `MutationObserver` that records any element ever carrying a listed class, kept in `sessionStorage` so full page loads don't lose it. The whole e2e suite (all four days of the story) found none of the 78; adding `.panel` to the list proved the watcher works. Restore the specs from a backup copy afterwards.
- Next focus: J (a feature). Best candidates from Ideas: Thursday's Next lesson with no button (Sarah, small and in the main story), or the cut-off with time left on Today.

### Run 10, 30 Dec 2026, 10:05 IST
- Focus: J (a feature). Picked from Ideas: Thursday's Next lesson with no button. Reading `nextLesson` showed the cause was wider than Thursday.
- Fixed (PR in this branch):
  - Friction: Home's Next lesson card lost its only button whenever the task it pointed at wasn't on Home: after Sarah opened Halden (or Northbridge) from the lesson and came back without finishing, on Wednesday when Halden was Tuesday's task, and on Thursday when the Larch split was Wednesday's. `TaskButton` only renders while the task is listed, and opened tasks are hidden. Now `lessonButton` picks the task, else the chat already open for that statement ("Open the Halden chat"), else a link ("Fork a skill" for spotted work on Thursday). Hurts adoption most: the engine promises exactly one next step, and a lesson with no way to act on it is a dead end in the education path. Hurts Sarah too (she has to find the chat in the sidebar).
  - Tests: unit for `lessonButton` (task on Home, back to the chat, Thursday's fork link, Monday's Northbridge, Wednesday's Halden); a new story test at the end (Tuesday, open Halden from the lesson, back to Home, the lesson opens the same chat).
- Deferred: Thursday's "Correct a result and say why" when Sarah never opened Halden still has no button (Ideas). Lesson 2 "Try @ in a chat" opens a new chat rather than the last one; fine as is.
- Not a problem: the story's Thursday shows lesson 6 done, because the story forks on Wednesday; run 1's buttonless Thursday came from a walk that skipped the fork.
- Learned: before building an idea as written, read the code behind it. The idea named one day; the cause (task buttons hide once opened) hit three lessons on three days. The story `reset()` helper is racy if the next step is Next day (see Recurring issues). Running one e2e test with `--no-deps` skips the 35 page tests and takes about 10 s instead of 2.5 minutes.
- Next focus: A (Home and Today), rotation restarts. Look at Home after Sarah opens tasks and leaves them half done, not only after finishing them.

### Run 11, 30 Dec 2026, 11:05 IST
- Focus: A (Home and Today), as Sarah on Monday and Tuesday, opening a statement and leaving it at each stop (inputs, review, after accept) before going back to Home; desktop dark.
- Fixed (PR in this branch):
  - Bug: opening a statement from Today removed it from Today at once, finished or not. On Monday, with the Northbridge review still waiting for her and the open wire not queried, Home said "2 things today" and listed only the position file and Priya's question; the only way back was the sidebar. Same for Halden on Tuesday. Now a started statement whose run isn't done stays on Today as "Started", with what it waits for ("Started. Tend needs an answer from you to carry on.", "Matched. Waiting for your review.", "Reviewed. Next: draft custodian queries.") and a primary Continue link to its chat; the count stays at 3. Once the run is done it leaves, as before (the story's Monday check still passes). The side sheet hides Later today and Not mine for a started item (setting one aside would have hit the started row's key). Hurts Sarah most (her unfinished cut-off work disappears: "nothing silently wrong"), and adoption (a half-done run looks lost).
  - Bug (latent): opening the same task twice (a double click, or a lesson button pointing at a task still listed) started a second chat and run. `openTask` now returns the open chat.
  - Tests: unit in `chat.test.ts` (the note at each stop, still hidden from other lists, a second open returns the same chat, gone once done); the story's last test now checks the Started row, its note, Continue's link, the header count, and that Continue lands on the same chat with one Halden chat in the sidebar.
- Deferred: `started_tasks` ignores the day, so opening Monday's position file also hides Tuesday's follow-up (Ideas; needs a look at whether they're the same item). "Tend has the right workflow ready for all of them" reads slightly odd when one is already started; left as is.
- Not a problem: after accepting Northbridge without drafting the query, the run waits on the "Draft custodian queries" step, so Today keeps it with "Reviewed. Next: ...". That's true: the open wire still needs a query before the cut-off, and the chat's next button is Draft a custodian query.
- Learned: a temporary vitest that prints `runs` status and `state.waitingFor` after each service call (`openTask`, `submitForm`, `acceptReview`, `emailVendor`) maps a run's states in 3 s, much faster than an e2e walk. Run 1 audited Home only after finishing each task; leaving tasks half done found what finishing hid.
- Next focus: B (Chat and harness). Also look at the deferred `in-bw` follow-ups on Tuesday after opening Monday's position file.

### Run 12, 30 Dec 2026, 12:05 IST
- Focus: B (Chat and harness), as Mike in a new chat: a question, a second one sent while the first answer streams, Stop, Enter straight after an answer, the suggested questions; desktop dark, phone light. Also run 11's deferred `in-bw` question, from the seed.
- Fixed (PR #57):
  - Bug: a message sent while Tend was still answering was saved before the answer, so the chat read question, question, answer, answer, and the first answer looked like the reply to the second question. With the live model (answers take seconds), the second stream also reset and then shared the live bubble, so both answers' words would interleave. The message box now holds the message while an answer is being written: Enter and Send keep the text and say "Tend is still answering. Send this when the answer is done, or press Stop."; the note goes once the answer is saved. Hurts Sarah (a garbled or misplaced answer at cut-off is "silently wrong") and adoption (a chat that scrambles a follow-up teaches people not to ask).
  - Tests: `m10-chat` holds the first answer back, sends during it, checks the note, the kept text, the disabled Send, then the order you, Tend, you, Tend.
- Not a problem: run 2's "Enter right after a reply was swallowed": pressing Enter as soon as the live answer went sent and got its answer; the earlier miss was the script. Run 11's `started_tasks` across days: the repeated ids are one item carried over (`in-bw` is the position file and its follow-ups with the same action, `rd-kes` is identical on Wednesday and Thursday, the aged breaks recur), so hiding the follow-up once the file is handled is right. Both ideas removed.
- Deferred (Ideas): five suggested questions get the generic answer in mock mode; production is live, so this only affects CI and local demos.
- Learned: in mock, an answer streams in under a second, so a race needs the reply route held with `page.route` to be testable. React's lint rule forbids `setState` in an effect; to reset state when a prop changes, compare with the previous value while rendering.
- Next focus: C (Workflow page).

### Run 13, 30 Dec 2026, 13:05 IST
- Focus: C (Workflow page), as Sarah on Daily cash breaks after each story step (Monday accept, Tuesday Halden correction, Wednesday v1.5 and the Treasury step, Thursday), every tab and Lantern, then Corporate action breaks on Thursday; desktop dark, phone light for the change.
- Fixed (PR in this branch):
  - Bug: History ("Every version of the skills in this workflow") came out in a random order: seeded versions share one insert time, so on Wednesday it read v1.5, v1.4, Draft v1.2, v1.2, v1.3. Now each skill in flow order, newest version first. A change that already ended with a full stop read "booked, and suggest querying the broker.. Overnight". Hurts Sarah (the version history she checks to see what changed reads out of order).
  - Friction: the health band counted ran well, needed a fix and open problems, but not runs waiting for her; with two hollow squares in the strip it said "0 open problems" and nothing else. The band now shows "1 needs you" / "2 need you", a link to the chat (one run) or the Runs tab. Hurts Sarah ("nothing silently wrong": work waiting before cut-off was only a hollow square).
  - Polish: Lantern read "Northbridge Custody statement, Monday: Reviewed: 9 matched"; now "Monday. Reviewed: ...". Needs attention's "1 suggestion" beside listed runs was plain text; it's now a "Review 1 suggestion" link to Improve.
  - Tests: the story checks the band's "1 needs you" link on Tuesday and the History order (and no "..") on Wednesday.
  - Flaky test: the story's Monday how-to question was typed while the summary answer was still streaming, so since #57 the message stayed in the box (failed about 1 in 4 locally; CI's retry hid it). It now waits for the answer to finish.
- Not a problem: "The draft waits for your OK" on a run Sarah accepted but never opened the draft for. The runner writes the draft right after Accept and waits at that gate; the chat shows it behind "Draft a custodian query". Home words it "Reviewed. Next: draft custodian queries."; both are true. "Halden statement, Thursday ... learned it in v1.2" while History dates v1.2 "2 weeks ago": seeded story text, left alone.
- Deferred: Needs attention still lists runs already learned from, including Sarah's Tuesday Halden correction after v1.5 took it in (Needs Manish, see Ideas). Corporate action breaks says "0 of 1 this week" for work that comes monthly ("1 last month, 2 so far this month"): `perWeek` is set in the seed; check with focus E.
- Learned: a server action started by a click (Start Tuesday) is cancelled if the test navigates away at once; wait for its visible result ("Demo day: Tuesday") before `page.goto`. `/Morning, Sarah/i` also matches Monday's "Good morning, Sarah", so it proves nothing about the day. Seeded rows inserted in one statement share `createdAt`: never order seeded data by time alone. Since #57, any e2e that sends a second message must wait for `.a.live` to be gone first.
- Next focus: D (Lantern).

### Run 14, 30 Dec 2026, 14:06 IST
- Focus: D (Lantern), as Sarah on Monday: Northbridge, Lantern opened by hand before and after Accept and after the draft, a how-to then a question for the model; Halden with the 07:30 rule added from Lantern, then "How do I add a rule?", "How do I stop it waiting...", the held second run reopened, an autonomy how-to; desktop dark.
- Fixed (PR in this branch):
  - Bug: Lantern opened by hand said "This run is waiting for your review" for every run that wasn't stuck or done, so right after Sarah accepted Northbridge it contradicted the stage bar (Custodian query) and Today ("Reviewed. Next: draft custodian queries."). A Lantern opened before Accept also came back unchanged after it. `runStateLine` now reads the run each time it opens: matched and waiting for review, reviewed with the next step ("Nothing goes out without your OK"), held by a rule, waiting for an input by name, failed, still working, finished. Hurts Sarah (the guide she opens when unsure tells her to do what she's done) and adoption (Lantern is the trust-building surface).
  - Bug: with the 07:30 rule on, "How do I add a rule?" still offered "Add a rule: wait until 07:30", and "Ask Tend about this run" said "or add the 07:30 rule so it waits next time". Both now check the workflow; the how-to says "Your rule ... is on." Hurts Sarah (Lantern repeats the action she just took).
  - Friction (from Ideas): a how-to answer stayed open beside the model's reply to the next question. A question for the model now closes an open how-to answer; a stuck Lantern stays. The Lantern button reopens the last Lantern about the run rather than an old how-to, and its dot shows while a stuck one is closed.
  - Tests: unit for `runStateLine`, reopening after Accept, the rule-on how-to, closing the how-to, and the button reopening the stuck Lantern after a how-to; the story checks Lantern by hand after Accept on Monday, the model question closing the how-to, and the rule-on how-to in the Lantern test. `docs/LANTERN-AUDIT.md` scenarios 14 to 16.
- Not a problem: after the draft is shown, Lantern says "This run finished. Nothing is stuck." and the stage bar says Done; Today agrees (the run is done once the draft is shown). The first Halden's "Ask" answer, "9 matched, 3 explained, 0 open", left out "not checked": the EUR line is explained, not counted as couldn't-check, in the mock findings.
- Deferred (Ideas): Halden's suggested questions offer "Why is anything marked open?" with 0 open; Lantern by hand could offer the run's next step as a button.
- Learned: a single audit spec that dumps the Lantern panel's `innerText` to stderr at each stop reads faster than screenshots for wording bugs; look at a few screenshots for layout. Fixing one stale state exposed the next (the button reopened an old how-to once the how-to auto-closed): after changing what closes a panel, walk what reopens it.
- Next focus: E (Adoption), then F.

### Run 15, 30 Dec 2026, 15:05 IST
- Focus: E (Adoption), as Alex on Monday before anyone used the demo, then after Sarah accepted Northbridge (Monday) and left Halden at its review with Lantern open (Tuesday): every Adoption tab and Alex's Home, desktop dark, the live panel in light.
- Fixed (PR in this branch):
  - Misleading number: Live "runs accepted" divided by every run, so a run still waiting for Sarah's review counted as turned down ("1 of 2" on Tuesday when the one reviewed run was accepted). It now reads "1 of 1 reviewed runs accepted" with "1 waiting for review" (and "stopped before a result" for a held run) underneath. `liveRuns` / `runStanding` in `src/lib/stats.ts`. Hurts Alex (reads half the runs as rejected) and adoption (the accept rate is the trust signal).
  - Misleading number: Lantern's "Got the run through" said "0 of 1" while the stuck run was still open, as if Lantern had failed. Stuck runs not finished yet stay out of the denominator and show as "1 run not finished yet". Hurts Alex (the page calls this the main Lantern measure).
  - Untrue copy: Alex's "Where people get stuck" said "Sarah forked one on Wednesday: feature it" on Monday and Tuesday, beside his own "Corporate action breaks: 6 asks, no skill" task. Until the corporate action skill exists it says "No skill yet. Forking Match and explain cash breaks covers most of it"; after, "Sarah forked Match corporate action breaks: feature it". Hurts Alex.
  - Polish: the Live tags in the live panel stretched the full width of their cell (a grid child); now tag-sized.
  - Tests: unit for `liveRuns` and `runStanding`; the story checks Alex's stuck copy on Monday, and the live panel and Lantern KPI with one run waiting for review and one held.
- Deferred: Alex's seeded task "Corporate action breaks: 6 asks, no skill" with Fork a skill is still on Thursday after the Wednesday fork (seed text on all four days; Ideas). Run 13's "0 of 1 this week" on monthly Corporate action breaks not looked at this run. The sample team numbers that disagree between Alex's Home and Adoption are already under Needs Manish.
- Not a problem: "Opened 1, 1 stuck run" with Live "said Yes 1 of 1": both true for Tuesday. The ladder and coverage heatmap are sample data, labelled so.
- Learned: a rate's denominator must leave out what hasn't been decided yet. Live numbers that look right after a full walk (everything accepted) go wrong mid-walk; audit them with work left open, the same lesson as run 11's half-done tasks.
- Next focus: F (Onboarding and first use).

### Run 16, 30 Dec 2026, 16:05 IST
- Focus: F (Onboarding and first use), as Sarah on Monday and Tuesday: unticking work, adding missing work with Enter and twice, every step, and the last screen's second button; desktop dark, phone dark.
- Fixed (PR in this branch):
  - Bug: "Try this morning's statement" opened Northbridge only on Monday (`day === 0 ? 'in-lark'`). On Tuesday to Thursday it dropped Sarah on Home with Halden unopened, so the button didn't do what it said; on Monday after she had finished Northbridge it would start a second run in a second chat. It now opens that day's statement (Halden on Tuesday, Northbridge on Wednesday, the match Tend made on its own when that's on), goes back to the chat if it's already open ("Continue this morning's statement"), says "Review this morning's match" for one Tend ran on its own, and isn't shown when there's nothing left to try. Hurts adoption (the first try from setup is the moment Tend has to land) and Sarah.
  - Polish: "Tend can do part of it" said "The three that take you longest" above two cards when she had unticked one, and showed an empty screen with all three unticked. The line counts the cards, and says what to do when there are none.
  - Friction: Enter in "Something missing?" did nothing (no form); the same work typed twice was listed twice (and gave React a duplicate key). Enter adds; a repeat (any case) is ignored.
  - Tests: `tests/unit/onboarding.test.ts` (the statement for each day, auto-run, Alex, an open one, a done one); a new story test at the end (Tuesday setup: Enter, a repeat, untick one, "The two ...", the button opens the Halden chat).
- Deferred: the server keeps at most 5 added pieces of work while the screen lets you add more (minor; a cap in the UI would match). Step 4's time figures are still fixed (already in Ideas).
- Not a problem: unticking a workflow removes it from Workflows (owner cleared), which is what "Untick anything that isn't yours" promises. The scan counts ("214 emails", "6 kinds of work") stay the same after unticking: they describe what Tend read, not what she kept.
- Learned: run 6 walked setup only on Monday; its second button was built around Monday's task id. Audit a screen on a later day whenever its copy says "this morning" or "today". The full e2e took 3.9 minutes with the new test.
- Next focus: G (Phone and light theme). Note: setting `data-theme` with `page.evaluate` before `page.goto` is lost on navigation; use the sidebar's Light theme link (desktop) or set it after the page loads.

### Run 17, 30 Dec 2026, 17:06 IST
- Focus: G (Phone and light theme), at 390 px in light theme as Sarah (Home, the Today sheet, the Northbridge chat through review, document, Accept, Lantern by hand and the draft; Access, a skill page, Create a workflow, New skill, Workflows, New chat), then Halden from + with the stuck Lantern, the status and flag menus, the wrap-up, the menu, the night screen, Tuesday's Improve tab and the workflow page Lantern; the fixes in light and dark.
- Fixed (PR in this branch):
  - Bug: below 1280 px Lantern sits in the chat after the review, so on a phone it opens out of sight. With Sarah scrolled up to the review, tapping the glowing Lantern button closed the panel she couldn't see, and a Lantern it reopened stayed off screen. The button now scrolls an open Lantern into view first and closes it only once it's in view; a Lantern it opens is scrolled to. Hurts Sarah (on a phone the stuck run's guide vanishes when she reaches for it) and adoption (Lantern is the trust surface). `docs/LANTERN-AUDIT.md` scenario 17.
  - Polish: the status menu on a review line ran 40 px off a phone's right edge (Sarah's main correction); it opens leftwards there. The + menu ran to the edge with long file names; it keeps inside the composer and wraps them (Ideas item removed). The night screen's moon covered the end of its first paragraph; smaller, in the corner, on a phone.
  - Tests: a new phone test in `m6-mobile` as Mike (+ menu and status menu inside 390 px; Lantern out of view, the button shows it, closes it, reopens it in view).
- Not a problem: the Today sheet looked layered over Home in the first shot; it was mid-animation (wait about 1.5 s). The toast over the composer and menu is the 3.5 s "Noted" toast. Light theme had no contrast problems on the pages walked. Access's tab row clipping "What Tend knows" is run 7's known tab-row polish.
- Deferred (Ideas): the chat header's height on a phone; the new-chat cards' two action placements and Create a workflow's narrow paste box.
- Learned: measuring `getBoundingClientRect()` of every open menu and panel against the viewport found the off-screen menu and the hidden Lantern in one pass, faster than reading shots. Playwright's default viewport is 1280 x 720, exactly the width where the chat Lantern turns into a fixed panel, so every desktop e2e test saw the fixed panel and none the in-chat one. The log is near 300 lines: the next run should fold runs 1 to 8 into the Summary.
- Next focus: H (Copy and accessibility). Include keyboard focus after the Lantern button scrolls to the panel.
