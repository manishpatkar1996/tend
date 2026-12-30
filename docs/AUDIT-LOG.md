# Audit log

The autopilot's memory (see `docs/AUTOPILOT.md`). Each hourly run reads the summary and the last five entries, then adds its own at the bottom.

## Summary

- Up to 29 Dec 2026 (built with Manish, PRs #1 to #44): M0 to M15 done; readable addresses; two-person switcher; run steps and Chase on Today; streamed chat with Stop and Ask again; harness caching and compaction (`docs/HARNESS.md`); Lantern audit and fixes (`docs/LANTERN-AUDIT.md`); Adoption rebuilt with live numbers and a measurement note; onboarding redesign; motion across the app.
- Tests at hand-over: 100 unit, 36 e2e (accessibility checks included).
- Runs 1 to 8 (30 Dec, PRs #46 to #53), one focus each: Home's progress stays true across days and Today's count matches the header (A); chat follow-ups skip questions already asked and each cited line links on its own (B); the workflow page reads live runs through `summariseRun` (C); Lantern stops offering the rule that's holding the run (D); live rates show counts on a handful with `share()` (E); onboarding's Skip keeps setup on Home (F); workflow tabs readable on a phone and links switch tabs (G); Adoption's charts read by screen readers, focus rings on the message box and Add work (H).
- Audit tricks that worked in those runs: a Monday to Thursday walk in one temporary spec with a 2600 px tall viewport (full-page shots don't work, the page scrolls inside `.scrollarea`); axe with `best-practice` at every impact; a keyboard walk reading `getComputedStyle(document.activeElement)` (it can't see rings drawn by a parent or an SVG stroke); walking a phone page at several scroll positions; a temporary vitest printing `howTo()` or run states for a list of inputs.
- Runs 9 to 17 (30 Dec, PRs #54 to #62): dead v1 code and 78 unused CSS classes removed, with guards against new ones (I); Next lesson keeps a button after its task is opened or its day passes (J); a half-done statement stays on Today with Continue (A); a message sent while Tend answers waits in the box (B); the workflow page counts runs that need you and lists History in version order (C); Lantern says where the run really is and stops offering a rule that's already on (D); live rates leave out runs not decided yet (E); setup's last button opens today's statement (F); the Lantern button shows Lantern on a phone and menus stay on screen (G).
- Audit tricks from those runs: a temporary vitest printing run states after each service call maps a run in seconds; leaving tasks half done finds what finishing hides; measuring every open menu's bounding box against 390 px; a `MutationObserver` fixture across the whole e2e suite proves CSS classes dead.
- From run 18, Manish asked for back-to-back rounds from `docs/ROADMAP.md`.

## Recurring issues

- e2e: Next keeps the previous page mounted but hidden. Filter shared controls with `.filter({ visible: true })` and wait for the new page's heading.
- e2e: animated numbers render twice (visible copy plus a screen-reader copy), so `getByText` on a number needs `.first()`.
- Axe checks colour contrast mid-animation (it reports nothing for a cell still fading in). Animate position, not opacity, on anything with text, and wait for chart animations to end before an axe scan (the Adoption test waits 1.6 s); two light-theme contrast failures hid this way until run 29.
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
- Seeded rows share one `createdAt` (one insert), so ordering them by time is random among ties. Order by a real key too (version, position). Seeded runs were inserted per workflow, so their ids aren’t time order either; `recentRunsFor` ranks them by their label.
- e2e chat: since the composer holds messages while an answer streams (#57), wait for `.a.live` to be gone before sending the next message, or the test flakes (CI's retry hides it).
- A panel that is fixed beside the page on wide screens and sits in the flow on narrow ones (chat Lantern below 1280 px) can be scrolled out of sight. A button that toggles it must check it's in view before closing it, and scroll to what it opens. Popover menus anchored `left:0` run off the right edge on a phone when their trigger sits at the right (the review's status pill); measure menus' bounding boxes against 390 px in audits.
- Lantern offers actions from fixed lists. Before offering one, check it isn't already done (a rule already on, a fix already applied), or Lantern suggests the thing that's causing the stop. Walk a second run after taking each Lantern action. The how-to answers too (`howTo` takes `waitRule`), and the text of "Ask Tend about this run".
- Lantern payloads are saved once and reopened later. Anything in them that describes the run (`happened` for `run_state`) goes stale as the run moves on; re-read the run on reopening. The Lantern button picks the open Lantern, else the latest, so reopening an older one must keep the button's open state right (`LanternButton` in `chat-client.tsx`).
- Live rates divide by what has been decided, not everything started: a run waiting for review or held by a rule is neither accepted nor turned down (`liveRuns` in `src/lib/stats.ts`). Check any new live rate with work left half done.
- Hard-coded Monday ids (`'in-lark'`, `day === 0`) look right in the Monday walk and break on later days: setup's "Try this morning's statement" went to Home on Tuesday to Thursday. Anything that means "today's statement" reads today's tasks (`statementToTry` in `src/lib/queries.ts`), and reuses an open chat. Grep for `day === 0` and literal task ids when auditing a later day. Literal workflow ids too: Home's "No skill yet" tag was `workflowId === 'lic'` and the ready count ignored it; whether Tend can do a task is `taskHasSkill` in `src/lib/stats.ts`.
- Keyboard focus: `disabled={pending}` on the button just pressed drops focus to the page. For a toggle or anything pressed again, keep it enabled (`aria-busy`) and ignore presses while pending. A panel opened on request (Lantern) takes focus; Close or Escape from inside gives it back to its button; a panel that opens by itself leaves focus alone. A modal (`aria-modal`) keeps Tab inside and gives focus back to what opened it.
- The first request after a fresh server seeds PGlite and takes seconds; right after signing in, the login page can still be mounted. Wait for the new page's heading before an axe scan, or it reports the old page.
- Chat model context: every card kind the chat service adds needs a line in `cardText` (`src/lib/chat/reply.ts`), or the live model answers without knowing what the person saw (skill updates, the fork and Treasury handoffs were missing until run 32). `tests/unit/context.test.ts` guards it. Workflows and skills go to the model by name, never by id.
- Parallel sessions: the roadmap session and the hourly run can overlap. Check open PRs and their last update first; leave a PR another session updated in the last half hour alone, pick other files, and open yours after theirs merges. Count the run number from both main's log and open PRs.
- Many users share one demo database: Reset or Next day in one tab (or by someone else) changes what every open page means. Chat actions go through `ctxFor(chatId)` (a gone chat sends the page to "That page isn't here"); Home's task buttons check `taskToday` and refresh. New actions on a chat or a day's item need the same.

## Ideas

Each names its user problem. The ones being built next are ordered in `docs/ROADMAP.md`; pick from here when the roadmap is done, or on a feature run (focus J).

- Sarah: show the cut-off (10:00) on Today with time left, and sort what's due first.
- Alex: a weekly digest view of where people got stuck (from Lantern and feedback causes), team totals only.
- Adoption: definitions versioned on the page (a small "definition changed" marker on charts).
- Lantern: cluster unanswered how-to questions into candidate topics (rules in mock mode).
- Sarah: a run waiting for her (review or a draft's OK) could show in the workflow page's Needs attention with Open the chat. Today Needs attention lists only runs that needed a fix, including last week's that are already learned (v1.2), which need nothing from her. Lantern on that page now points at runs waiting for her (run 4); the Needs attention panel still needs Manish's call on whether it means "needs you now".
- Sarah: when the 07:30 rule holds a run, a "Match without the EUR lines this once" action in Lantern (the runner has no override yet; the run sits held until she runs it again).
- Adoption: onboarding's "Try this morning's statement" is a secondary button on the last screen; the spec puts the try before "It gets better", with "That's your first saved answer" after Accept. Worth a measured look (time to first result) if Manish wants the try earlier.
- Sarah: the Adoption-style tooltips (`data-tip`) on the workflow page and Home's work map read only on hover or focus; a screen reader gets the label but a phone gets nothing. Tap to show, if a phone audit finds it matters.
- Sarah: a half-done run on Today could show how long it has been waiting against the 10:00 cut-off ("Waiting for your review since 07:14"), once the cut-off idea is built.
- Sarah: queue a message typed while Tend answers and send it when the answer is done, instead of asking her to press Enter again, if a live check shows people type ahead often.
- Alex: after Sarah forks the corporate action skill (Wednesday), Thursday's seeded task still says "Corporate action breaks: 6 asks, no skill" with Fork a skill. Swap it for "feature it" once the skill exists (as "Where people get stuck" now does), if Manish agrees the seed text can follow the story.

## Entries

### Run 18, 30 Dec 2026, 18:05 IST (round 1)
- Focus: H (copy and accessibility), as Sarah on Monday (Home and the Today sheet, the Northbridge chat through review with Lantern by keyboard, the workflow page's tabs and Lantern, five other pages) and as Mike (a stuck Halden chat): axe at every impact (WCAG 2.1 AA and best practice) and a keyboard walk logging where focus lands after each key.
- Mid-run, Manish asked for back-to-back rounds from a roadmap: `docs/ROADMAP.md`. This is round 1. Runs 0 to 8 folded into the Summary.
- Fixed (PR in this branch):
  - Bug: the chat's Lantern button disabled itself while it worked, so pressing it from the keyboard dropped focus to the page. A Lantern opened from the button or `?` didn't take focus (its actions sit before the message box in the page, so Tab never reached them), Escape didn't close it, and Close left focus nowhere. The button now stays focusable (`aria-busy`), a Lantern she asks for takes focus, and Close or Escape gives focus back to the button. A Lantern that opens by itself on a stuck run leaves focus where it is. Same on the workflow page. Hurts Sarah (keyboard users lose their place exactly when they're stuck) and adoption.
  - Bug: Today's side sheet is a modal dialog, but Tab walked out of it into Home behind it, and closing it left focus wherever it was. Tab now wraps inside the sheet, and closing gives focus back to the item's title. Hurts Sarah.
  - Polish (moderate axe): the chat page had no main heading (its title was an h2) and Lantern's sections were h4 straight after the workflow page's h1. The chat title is now the h1, the review and document titles h2, Lantern's name h2 and its sections h3, styled as before. The sheet is a div (`role="dialog"` isn't allowed on `aside`).
  - Tests: a keyboard test in `m9-a11y` (the sheet's wrap and return; the workflow Lantern in and back; the chat Lantern as Mike, not taking focus when it opens by itself, the button keeping focus, Escape and Close returning it; heading rules on the chat).
- Deferred to round 2: the review's status and flag menus open from the keyboard but leave focus on the button, ignore arrow keys and don't close on Escape (the phone test closes the menu by clicking elsewhere); tab rows don't move with the arrow keys.
- Not a problem: "page has no h1" on Home right after signing in. The first request seeds PGlite and takes seconds, and the login page was still mounted (see Recurring issues).
- Learned: `disabled={pending}` is on most buttons in the app; it only hurts when focus is on the button pressed, so fix it where the button stays on screen (toggles, Lantern). An audit spec that logs `document.activeElement` after each key press shows focus bugs in one pass; a screenshot can't.
- Next: round 2 of `docs/ROADMAP.md` (keyboard: review menus and tab rows).

### Run 19, 30 Dec 2026, 18:38 IST (round 2)
- Focus: H continued (keyboard), as Sarah (tab rows on the workflow page, Workflows, Access, a skill page and Home's map views; Adoption as Alex) and as Mike (a Halden chat: the review's status and flag menus, the message box's + menu).
- Fixed (PR in this branch):
  - Bug: the review's status and flag menus, Sarah's way to correct a line, opened from the keyboard but left focus on the button, ignored the arrow keys and didn't close on Escape; the menu stayed open until a click elsewhere. They now open with focus on the current status (or the first reason); arrows, Home and End move; Escape closes and gives focus back; choosing gives focus back to the button. Screen readers hear a menu (`role="menu"`; the status choices are `menuitemradio` with the current one checked) and whether it's open (`aria-expanded`). Hurts Sarah (corrections are what Tend learns from; by keyboard the menu was a trap).
  - Friction: tab rows (workflow page, Workflows, Access, Adoption, skill page, Home's map views) ignored the arrow keys and made Tab walk through every tab. `tabKeys` in `src/components/tab-keys.ts` gives each the ARIA tabs pattern with one tab stop. Hurts Sarah and Alex.
  - Friction: the message box's + and @ menus didn't close on Escape. They do now, and focus goes back to the button when it was in the menu.
  - Tests: a keyboard test in `m9-a11y` (tab rows with the address following, the + menu, the status menu's keys and choosing, the flag menu, axe on the open menu). The story picks menu choices by their new roles; the steps are the same.
- Not a problem: choosing the status a line already has. `setFindingStatus` already drops an edit back to the original, so nothing is marked edited by mistake.
- Learned: changing an element's role breaks `getByRole('button', ...)` in the story (it failed at Halden's status menu). Grep the tests for the element's text before changing a role.
- Next: round 3 of `docs/ROADMAP.md` (chat answers that make sense).

### Run 20, 30 Dec 2026, 18:45 IST (round 3)
- Focus: B (chat), as Sarah (a new chat and its suggested questions) and as Mike (a Halden chat with nothing open, then a new chat).
- Fixed (PR in this branch):
  - Friction: after a run with nothing open (Halden: 9 matched, 3 explained, 0 open), the suggestions offered "Why is anything marked open?" (and "What's still open?" and "Who should I query about it?" after Accept), whose answer is "Nothing is open". Suggestions now take the review's counts: with nothing open they offer "What was explained, and why?", which lists the explained lines with their quotes. Hurts Sarah (questions that don't fit the run read as Tend not looking).
  - Bug, live model too: the `recentRuns` tool the live model calls for "what did my last runs find?" said newest first but listed Sarah's seeded history in insert order (last month's tie-out, then last week's trade, with last Friday's statement later), because the seed inserts runs per workflow. It gave runs made in the demo no result (they carry no saved summary) and ran a result into its reason ("4 items to explain One fee was booked late"). It now puts runs made in the demo first, then the seeded history by its label ("Last Fri 07:22" before "Last week" before "Last month"), reads live runs through `summariseRun`, and punctuates. Hurts Sarah (a wrong "latest run" in production).
  - Mock: the five suggested questions that got the generic answer (what to do after sending the query, which workflow fits, what the statement shows, what Tend can do for cash breaks, what my last runs found) get real answers in mock mode. The last calls `recentRuns`, as the live model would, so the chat shows "Read your recent runs". Helps CI and local demos.
  - Tests: unit for suggestions with counts, the mock answers and the runs order; e2e in `m10-chat` (a Halden chat suggests and answers the explained lines; a new chat's "What did my last runs find?" lists runs with the tool's note).
- Learned: "seeded rows share one time" (Recurring issues) also hides in tools the live model calls; anything that claims "newest first" over seeded rows needs a real recency key. The unit test for the runs answer passed while the text ran sentences together; a screenshot of the answer caught it.
- Next: round 4 of `docs/ROADMAP.md` (Lantern by hand offers the next step).

### Run 21, 30 Dec 2026, 19:01 IST (round 4)
- Focus: D (Lantern), as Mike on Northbridge: Lantern opened by hand before the review, left open through Accept and the draft; as Sarah, the story's Lantern by hand after Accept.
- Fixed (PR in this branch):
  - Friction: Lantern opened by hand on a run waiting for her offered only "Ask Tend about this run" and "See the workflow", so the guide she opened when unsure didn't point at the step in front of her. Its first button is now the run's next step: "Go to the review" (scrolls to the review and puts focus on the first open or explained line, else Accept) while it waits for her review, then "Draft a custodian query" once she's accepted. Hurts Sarah and adoption (Lantern should move her on, not only explain).
  - Bug: a Lantern left open while she accepted kept saying "Tend has matched it. It's waiting for your review." until she closed and reopened it (run 14 fixed the reopen, not the open panel). An open "where the run is" Lantern now follows the run after Accept and after the draft ("This run finished").
  - Tests: unit for the next-step buttons, the draft from Lantern (once, even pressed twice) and the open Lantern after Accept; e2e as Mike (Go to the review focuses a line, Lantern follows Accept, its draft button writes the draft); the story checks the button after Accept. `docs/LANTERN-AUDIT.md` scenarios 18 and 19.
- Learned: a Lantern payload is a snapshot; besides reopening (run 14), anything that moves the run on (Accept, the draft) must refresh an open one. `refreshRunLantern` in `service.ts` does it for the run-state Lantern; a stuck Lantern keeps its own wording.
- Next: round 5 of `docs/ROADMAP.md` (Sarah on a phone).

### Run 22, 30 Dec 2026, 19:13 IST (round 5)
- Focus: G (phone), as Sarah on Home and Access and as Mike in a Northbridge chat with Lantern open, at 390 px with touch.
- Fixed (PR in this branch):
  - Friction: on a phone the chat header took four rows (title, workflow, stages, then Lantern alone), about 140 px of a 844 px screen above the review. The workflow and Lantern now share a row: about 108 px. Hurts Sarah on a phone (less of the review on screen).
  - Friction: Home's "Your work" opened on the map, whose labels can't be read at 390 px, and said "Point at a bubble", which a touch screen can't do. Below 560 px it opens on Lanes (a view picked by hand stays), and on a touch screen the map says "Tap a bubble to open its workflow", which is what a tap does. Read with `useSyncExternalStore` so the first render matches the server's. Hurts Sarah on a phone.
  - Polish: tab rows that scroll sideways cut a label mid-word with nothing saying there's more (Access hid "Activity" entirely). They fade at the right edge until scrolled to the end (a scroll-driven animation; browsers without it look as before).
  - Tests: a touch-phone test in `m6-mobile` (Lanes first, Map says Tap, the fade there and gone at the end, the chat header's rows and height).
- Checked: round 4's Lantern by hand on a phone shows "Go to the review" first and reads well.
- Learned: `getByRole('region', { name: 'Your work' })` matches two regions on Home; use `section.cloud`. Choosing a view from the screen width in `useState`'s initializer would mismatch the server's HTML; `useSyncExternalStore` with a server value of false doesn't.
- Next: round 6 of `docs/ROADMAP.md` (Alex on a phone: Adoption's heatmaps).

### Run 23, 30 Dec 2026, 19:22 IST (round 6)
- Focus: G (phone), as Alex at 390 px with touch: every Adoption tab, scrolled through.
- Fixed (PR in this branch):
  - Friction: Adoption's heat grids (Coverage by workflow on Overview, Who keeps using it on Funnel) ran past the screen: the latest week, the one column that carries its value ("58%"), was cut off, and the week labels ran together ("3 Nov10 Nov17 Nov"). On a phone the row names take less room (with an ellipsis; the cell labels, tooltips and Show as table keep the full names) and every other column label hides, counting back from the latest, so all columns fit and the labels read. The column count moved from an inline style to a CSS variable so the phone layout can override it. Hurts Alex (on a phone the latest coverage, the number he looks for, was hidden).
  - Tests: `m6-mobile` checks both grids as Alex (no cell past 390 px; half the labels shown, the latest included).
- Not a problem: the ladder, outcomes and live tiles fit at 390 px.
- Learned: an inline `gridTemplateColumns` can't be changed by a media query; pass the count as a CSS variable and keep the template in the stylesheet. `visibility: hidden` on a label also takes it out of the accessibility tree, which is fine here because each cell's label names its column.
- Next: round 7 of `docs/ROADMAP.md` (many users at once).

### Run 24, 30 Dec 2026, 19:33 IST (round 7)
- Focus: many users at once (Manish asked for testing with many users). Four browsers in parallel: Sarah, a second Sarah tab, Mike and Alex. Both Sarah tabs opened the same statement, matched and accepted at the same moment while Mike ran Halden and asked a question and Alex walked every Adoption tab; then one Sarah tab pressed Reset and later Next day while the other kept working.
- Fixed (PR in this branch):
  - Bug: after a Reset from another tab (or by someone else using the shared demo), any action in a chat that was open, such as changing a status or Accept, failed with "Chat not found" (HTTP 500) and the page turned into "This page didn't load". Chat actions now check the chat first (`ctxFor` in `chat-actions.ts`) and send the page to the chat's address, which shows "That page isn't here ... the demo was reset since you opened the link" with Go to Home. Hurts Sarah and adoption (a demo that errors in front of someone undoes the trust it's building).
  - Bug: a Home left open on Monday after Next day elsewhere still listed Monday's items; opening one said "Not part of the sample story", which isn't true. Now it says the demo is on Tuesday and Home refreshes to Tuesday's work.
  - Tests: e2e as Mike (an action on a chat that's no longer his shows "That page isn't here"); the story's overnight test keeps a second tab on Monday's Home and opens an item there after Tuesday starts.
- Not a problem: two tabs opening the same statement at once got one chat (run 11's `openTask` holds); simultaneous Match and Accept made one review, one wrap-up and one feedback bar; each person's recent chats show only their own; Alex's live tiles counted both people's runs (team totals, as designed). No page errors, no 500s, and pages loaded in under a second with four people active.
- Learned: in a multi-browser audit, Next keeps the previous page mounted, so a script's `#composer-input` matched two elements; filter by visible as the e2e tests do. Testing "a chat that's gone" without Reset (page tests can't reset): switch the persona cookie under an open page.
- Next: round 8 of `docs/ROADMAP.md` (onboarding's time figures).

### Run 25, 30 Dec 2026, 19:43 IST (round 8)
- Focus: F (onboarding), as Sarah on Monday and in the story's Tuesday setup.
- Fixed (PR in this branch):
  - Polish (drift risk): step 4's "45 min, 9 min each time" came from numbers copied into the onboarding screen, separate from the workflow's own `timeBefore` / `timeWith`, which its page shows as "9 min typical, was 45 min". They agreed today by hand. The cards now read the workflow's values, so the two can't drift; a workflow with no time with Tend yet ("—") shows no line. Helps adoption (the first two minutes and the workflow page tell the same story).
  - Friction: "Something missing?" let Sarah add any number of pieces of work, but setup keeps only five (`finishOnboarding` slices to 5), so a sixth vanished silently. After five the box gives way to "That's 5 added. Add more later from Workflows with Create a workflow." Helps adoption.
  - Tests: the story's Tuesday setup adds five, checks the note and the box gone, and checks Daily cash breaks' card shows its own times.
- Learned: the "two copies of a made-up number" issue (Recurring issues) covers onboarding too; grep for a number's text across `src/components` before trusting a screen's figures.
- Next: round 9 of `docs/ROADMAP.md` (keyboard review: J, K, A, E).

### Run 26, 30 Dec 2026, 20:04 IST (round 9)
- Focus: J (a feature from the roadmap): keyboard review, as Mike on Northbridge.
- Built (PR in this branch):
  - Feature: with focus in the review, J and K move between lines (focus on each line's status), E opens the line's status menu, F its flag menu, A accepts. J with nothing focused starts on the latest review's first line. A hint under the review says so (hidden on phones, like Today's). Helps Sarah: twelve lines before 10:00 without reaching for the mouse; how we'd know: keyboard Accepts in the event log, if Manish wants them counted.
  - Bug: pressing Enter on Accept replaced the button with a pill and dropped keyboard focus to the page. Accept (by key or button) now moves focus to the next step, the wrap-up's "Draft a custodian query", once the accepted review is on screen.
  - Tests: a keyboard review test in `m9-a11y` as Mike (J from the page, J and K, E and F with Escape back, A, focus on the next step, the hint gone).
- Learned: focusing something the server is about to render must wait for the render, not the action's promise: a `requestAnimationFrame` after `await action()` passed alone and failed under the full suite's load. An effect on the state that render brings (`p.accepted`) is reliable; repeat the tests with `--repeat-each=2` to shake such races out.
- Next: round 10 of `docs/ROADMAP.md` ("Since yesterday" on Home).

### Run 27, 30 Dec 2026, 20:07 IST (round 11)
- Focus: I (code health) from the roadmap: a routing check for chat questions in mock mode. Round 10 ("Since yesterday" on Home) went to Needs Manish instead: it adds new lines to the demo's Home on Tuesday to Thursday and repeats what Today and Things to improve already show.
- Fixed (PR in this branch):
  - Tests: `tests/unit/routing.test.ts`, one table of questions and where each goes (a Lantern how-to topic, or the model), plus the tool the mock model calls (recent runs, memory, none) and a how-to getting no model reply on top. A change to the topic patterns that moves a question now shows up as a one-line diff.
  - Bug, production too (Lantern answers how-to questions without the model): the table caught three misroutes. "How do I teach it the dividend rule?" got the input-rules answer (any "rule" matched); "How do I share a skill with a colleague?" got "how to make Tend better" (any "skill" matched first); "Where can I see what Tend knows about me?" fell to the model ("knows" didn't match "know about me"). The rules topic now skips questions about teaching a skill, the improve topic skips questions about sharing, and the memory topic matches "knows". Hurts Sarah (Lantern answers a different question than she asked) and adoption.
- Learned: write the routing table before trusting topic regexes; the first draft of the table found three bugs that months of single-question tests hadn't. Folded runs 9 to 17 into the Summary (the log was near 270 lines).
- Next: the roadmap's rounds are done or with Manish. Pick from Ideas, or restart the rotation at A with the new keyboard and phone changes in mind.

### Run 28, 30 Dec 2026, 20:30 IST (round 12)
- Focus: H (keyboard), as Mike in a Halden chat, pressing every chat button from the keyboard and logging where focus lands. Added batch 2 to `docs/ROADMAP.md`.
- Main's CI went red after #71: the keyboard review test pressed A before focus came back to the flag (the menu gives focus back in the next frame), so A landed on the page. It passed locally and in #71's own CI, then failed twice on main and on #72. #72 now waits for the flag to have focus; merging it fixes main.
- Fixed (PR in this branch):
  - Bug: every chat button pressed from the keyboard dropped focus to the page, because it disables itself while it works or gives way to its result: Match the statement, Keep this right (becomes Pinned), Lantern's steps (done), Did this help?, wrap-up choices, the feedback bar, Draft a custodian query. A keyboard user started again from the top after every action. The chat now keeps their place after each update (`useFocusKeeper` in `chat-client.tsx`): the same control if it's usable again, else the next control in its card (or the one before: Pinned gives focus to Accept), else what follows, else the message box. Only for keyboard use; a mouse user's next click decides. Hurts Sarah (keyboard) and adoption.
  - Tests: an e2e in `m9-a11y` (Match to the first line, a Lantern step to the next, Pinned to Accept, a wrap-up choice to the next choice, and no focus move after a mouse click), run three times.
- Learned: rebuild before rerunning e2e after any source change; a stale build made a fixed bug look unfixed for two rounds of debugging (the `.next` chunk didn't contain the new check). A focus move that waits a frame (`requestAnimationFrame`) races the next key press in a test; assert focus before pressing the next key.
- Next: round 13 of `docs/ROADMAP.md` (light theme).

### Run 29, 30 Dec 2026, 20:42 IST (round 13)
- Focus: G and H (light theme), switching with the sidebar's Light theme link: the review with a status menu opened by keyboard, Lantern with focus, Access's tab row and Adoption on a phone, every Adoption tab, axe at each stop.
- Fixed (PR in this branch):
  - Bug (serious axe, light theme): Adoption's heat grid wrote the latest week's value ("58%") in white on the middle purple, which is the same in both themes: 4.2:1, under AA. Light theme now writes that shade's value in ink. The funnel's drop labels ("-2", "-4") used a fixed red on a pale pink, also under AA in light; they use the theme's red. Hurts Alex (the numbers he reads) and anyone on the light theme.
  - Test gap: the Adoption accessibility test scanned before the cells finished fading in, so axe skipped their contrast; it now waits for the animation and covers every tab in light too.
  - Friction: a line's status or flag menu opened near the bottom of the chat ran under the message box (opened by keyboard, its focused choice was out of sight). The menu now scrolls fully into view when it opens.
  - Tests: Adoption a11y in light on all tabs; an e2e that opens the status menu on a line at the bottom edge and checks it's in view (it fails without the fix: the menu's bottom was 180 px below the visible area).
- Not a problem: the menus, Lantern's focus ring, the tab fade and the keyboard hint read well in light.
- Learned: setting `data-theme` with `evaluate` and clicking the sidebar's Light theme link give the same colours; the difference here was timing, not theme. Check a new test fails without its fix (build the old code, run it): this one did.
- Next: round 14 of `docs/ROADMAP.md` (new-chat cards on a phone).

### Run 30, 30 Dec 2026, 20:52 IST (round 14)
- Focus: G (phone), as Sarah at 390 px with touch: the new-chat page, Create a workflow, New skill (and both forms on desktop after the change).
- Fixed (PR in this branch):
  - Polish: the new-chat page's "Pick up today's work" rows showed their action in two places: on the right when it fitted, under the tags when it didn't ("Match positions"). On a phone every row now puts it under the title and tags.
  - Polish: Create a workflow's "Paste the procedure here" box was 220 px wide in a 358 px card (a textarea's own width). Text boxes with the `search` style now take their card's width; the step editor and New skill's boxes already did and look the same.
  - Tests: a phone test in `m6-mobile` (each row's action under its title; the procedure box over 80% of its card).
- Learned: a `textarea` sizes itself by its `cols` (about 20 characters) unless given a width; `min-width` alone left it narrow.
- Next: round 15 of `docs/ROADMAP.md` (Thursday's lesson with no button).

### Run 31, 30 Dec 2026, 20:05 IST (scheduled hourly run)
- Another session was running the roadmap rounds at the same time (runs 26 to 30, PRs #71 to #75, minutes apart). This run waited for each of its PRs to merge before opening its own, so only one autopilot PR was open at a time, and took a focus that touched none of its files.
- Focus: A (Home and Today), as Sarah Monday to Thursday without following the story (Northbridge accepted by keyboard on Monday, nothing done Tuesday or Wednesday), and Today by keyboard (J, K, Enter, Escape); desktop dark.
- Fixed (PR in this branch):
  - Untrue copy: on Wednesday Home said "4 things today. Tend has the right workflow ready for all of them." right above the Larch split tagged "No skill yet" with only Start. The count took any task with a workflow; Corporate action breaks has one, but its skill doesn't exist until Sarah forks it. It now counts a task only if its skill (or its workflow's first skill) exists: "ready for 3 of them". The "No skill yet" tag uses the same check instead of the literal `'lic'`, so it goes once the skill exists. Hurts Sarah ("nothing silently wrong": the summary she reads first overstated what Tend can do) and adoption (Tend explaining itself truthfully is the trust bet).
  - Tests: unit for `taskHasSkill` (own skill, workflow before and after the fork, a gap step, nothing, an unknown workflow); the story checks Wednesday's tag and "ready for 3 of them" before the fork.
- Deferred (next run): after Start on the Larch split and the fork, Sarah going back to Home finds the split gone from Today with no Continue, until she matches it. The chat has no run yet (the wrong-skill message runs nothing), so `unfinishedRuns` finds nothing and the started task stays hidden. Same class as run 11's half-done statement.
- Not a problem: "14 min with Tend today" on Monday morning before anything ran, and "Top 40%" on Wednesday with nothing done since Monday: `progress()` is the spec's made-up formula (base plus 4 a day); Manish's call if it should start at 0. Today by keyboard worked (J and K move, Enter opens the sheet with focus on Close, Escape gives it back). Keyboard review from run 26 worked (J to the lines, A to Accept, focus on "Draft a custodian query").
- Learned: when another session is shipping in parallel, check open PRs and branch names before starting, pick files it isn't touching, and open the PR only after its last one merges. A Monday-to-Thursday walk that skips the story's steps finds copy written for the happy path.
- Next: the roadmap's rounds come first. The deferred Larch item (a started task with a chat but no run vanishes from Today) is a bug in Sarah's Wednesday; worth a round after round 16, which looks at the same workflow.

### Run 32, 30 Dec 2026, 21:05 IST (scheduled hourly run)
- Two autopilot PRs were open at the start (#76 from the last hourly run, #77 from the roadmap session), both updated minutes earlier by sessions still driving them. This run left both alone, audited meanwhile, and opened its PR after #76 merged. Two log entries already say "run 31" (main's and #77's); this is 32.
- Focus: B (chat and harness), reading what the model gets in `src/lib/chat/reply.ts` against every card the chat service adds, and printing the context for the Halden correction and the Wednesday fork with a temporary vitest.
- Fixed (PR in this branch):
  - Bug, live model: three cards the chat shows never reached the model. After Sarah's correction became a skill update ("6 still right. Applied as v1.4", with Undo), the model didn't know; asked "did my correction stick?" it could only guess. Same for an undo, a change held back by the replay, the Halden wire routed to Treasury, and the corporate action fork. `cardText` now has a line for `offer` (applied, held or undone, with the rule and the replay count), `esc` and `forked`, worded as the cards are. Hurts Sarah ("corrections that stick" is the promise; an answer that doesn't know is the opposite) and adoption.
  - Bug, live model: Wednesday's corporate action review reached the model as "Review: Match and explain cash breaks v1.1 on Northbridge statement", the wrong skill, which the fork exists to replace. It now names the review's own skill ("Match corporate action breaks v1.1 on Northbridge notice"), and earlier reviews name theirs.
  - Bug, live model: a workflow or skill picked with @ reached the model as its internal id ("(chose the workflow lic)", "(chose the skill reply)"), which a model can repeat to Sarah. It now reads the names from the database ("Corporate action breaks", "Draft a custodian query").
  - Tests: `tests/unit/context.test.ts`: a guard that fails when the chat service adds a card kind `cardText` has no line for (it fails on main: offer, esc, forked); the correction's update and undo; the fork and the corporate action review by name; picks by name; the Treasury card. `docs/ARCHITECTURE.md` says so.
- Not a problem: the `wrongskill` line still says "No corporate action skill yet" after the fork. It was true when shown, and the `forked` line follows it, so the model reads the order. Mock replies don't change (they read the review, not the text), so e2e needed nothing new; no screen changed.
- Learned: the model's view of a chat drifts from the screen's whenever a card kind is added (three of eighteen had no line); a guard that reads the service's `add(..., 'kind')` calls keeps them in step, like the CSS-class guard. Printing `chatMessagesFor` for a chat is the fastest way to audit what the model sees.
- Next: C (workflow page), unless the roadmap session is still running rounds 16 and 17; then pick files it isn't touching (check open PRs first).

### Run 33, 30 Dec 2026, 21:02 IST (round 15)
- Focus: A and J (Home's adoption engine), from the Ideas list: Next lesson "Correct a result and say why" later in the week.
- Fixed (PR in this branch):
  - Friction: from Wednesday, if Sarah hadn't corrected anything and had never opened Tuesday's Halden statement, the lesson had no button (its only target was the Halden chat). The story's own Thursday showed it that way. The lesson now points at a statement on Home she can still correct: Thursday's Halden match that Tend made on its own ("Review the Halden match"), then the Northbridge match, then Wednesday's Northbridge statement; then the Halden chat; and with none of those, "Try it on a statement" (a new chat, where + attaches one). Fresh statements come before Tuesday's chat, whose review may be accepted already. Hurts adoption most (the engine promises one next step; a lesson with no way to act is a dead end).
  - Tests: unit for each case; the story's Thursday checks the lesson's "Review the Halden match" button.
- Learned: a lesson's target should be something she can still do: an accepted review can't be corrected, so an open chat isn't always the right fallback.
- Next: round 16 of `docs/ROADMAP.md` (Corporate action breaks' week figures).
