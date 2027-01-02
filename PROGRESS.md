# Progress

## 2026-12-26: M0 (first push)
- Next.js 16 app with the prototype's stylesheet and icons; shell with sidebar, persona switcher, demo day and Reset.
- Drizzle schema (about 25 tables) and first migration. PGlite locally and in CI; Neon in production via `scripts/db-setup.ts` at build time.
- Seed extracted from the prototype into `src/db/seed-data.json` (3 personas, 15 skills, 6 workflows, 3 documents, 49 tasks, past runs, proposals).
- Demo password gate (`src/proxy.ts`, `DEMO_PASSWORD`).
- Home reads tasks (with source, workflow, skill) and Things to improve from the database. Other pages are placeholders.
- Tests: 4 unit (seed, steps, reset), 3 e2e (gate, Home, persona switch, workflows list). All passing locally.
- CI: typecheck, lint, unit, build, e2e on every push and PR.

## 2026-12-26: health check
- `GET /api/health` (public, outside the password gate) reports `database: neon|pglite` and seeded counts. PR #1.
- Preview and team URLs are behind Vercel deployment protection, so the loop can't open them; it uses GitHub commit statuses for deploy results.

## 2026-12-26: M1 Home and Workflows list (PR #2)
- Home: composer (sends the question to /chat; the chat itself is M2), task rows link Alex's insight tasks to their pages, "auto-run on" on the invoice skill once it's on, the auto-run question (Wednesday onwards, until Sarah answers), Things to improve with the day's subtitle and an empty state, Alex's "Auto-run across Operations" panel, and This week with AI (hours back, day bars, tiles, peers, per-workflow table, next skill to try).
- Workflows: suggested workflows box (Not mine works; Set it up goes to the create page, M5), legend, workflow cards with health badge, coverage and step chain, Add a workflow, Skills library tab (search, team, sort), Suggested skills tab. Mike and Alex get My skills first.
- `src/lib/stats.ts`: skill status, coverage, health and the This week numbers, ported from the prototype with unit tests.
- Schema: `twins.toolkit` (the skills in a person's workflows, from the prototype's MINE) and `demo_state.auto_run_asked`. Migration 0001 backfills the toolkit for databases seeded before it (production).
- Placeholder pages so links don't 404: workflow detail, skill page, create workflow, create skill.
- Decisions: the auto-run question shows for Sarah from Wednesday until she answers (the prototype also waits for her first review; that signal arrives with the runner in M2). "Colleagues helped" is 3 once the invoice skill is at v1.4 or later. "Learned this week" counts skill versions labelled with a demo day.

## 2026-12-26: M1 Workflow page and skill page (PR #3)
- Workflow page: header (Share with team, Run workflow), health band (run strip, counts, coverage, typical time), How it works in read mode (sources with Connect for Coupa when the twin has no access, steps with who, only-when, inputs on the gather step, skill chip with version, produces, waits-for-OK gates, what you get), Needs attention (what didn't go well, suggestions for this workflow), Recent runs (expandable), How you like it done (add and delete preferences, confirm or delete learned skill preferences), Rules.
- Skill page: summary, cleared-for and approval badges, Good at / Not for / Try saying, Share with a colleague (copies the link), tabs: Overview (what it learned, health, your preferences), Instructions (front matter, SKILL.md read-only, Changes need approval switch works), Examples (keepers).
- Workflows page opens on a tab from `?tab=` (the skill page's All skills link goes to the library).
- Seed: GOOD (good at / try saying) extracted from the prototype.
- Decisions: accepting or rejecting workflow suggestions waits for M4 (shown read-only now). Edit steps waits for M5. Undo and changing a skill with the agent wait for M3. The auto-run switch on the workflow header waits for M5.
- Production check after PR #2: Vercel status on the merge commit was success. The loop couldn't open /api/health this run (the host isn't on this session's network allowlist and the fetch approval timed out).

## 2026-12-26: M1 Your twin, Adoption, e2e per persona (PR #4). M1 done.
- Your twin: What it knows (waiting for your OK, about you, everywhere, right now with Clear, preferences per workflow, never stored), Access (switches for the six read-only connections; turning Coupa on removes "asks you (no Coupa)" from the invoice workflow), Activity (seeded week; the runner logs real activity from M2).
- Adoption for Alex: Overview, Funnel (skill picker), Quality and learning (changes learned this week from skill_versions plus the sample cash-break change), People and opportunities (Core AI picks are a local choice for now; "Featured on Home" has no consumer yet). Opens on a tab from `?tab=`.
- Alex's Home tasks link to the matching Adoption tab.
- e2e: `tests/e2e/m1-personas.spec.ts` walks each page for Sarah, Mike and Alex. Mutating tests use Mike's twin so they don't race the Sarah tests running in parallel.

## 2026-12-26: M2 runner (PR #5)
- `src/lib/runner`: `startRun`, `advance` (exactly one step per call, saved to `run_steps`), `advanceUntilStopped`, `resume` (review decisions, OK on a draft, inputs given when asked). Ported from the spike.
- Gather checks the workflow's inputs: a missing required one stops the run (`needs_input`), a missing optional one is listed in `state.missingOptional` for the executor to mark as couldn't check.
- "Only when": known conditions in code (something not fine, bank details changed, amount over N); anything else goes to `deps.evaluateCondition` (Haiku in M3) and is logged; with none wired in, the step runs.
- Gates: `you` steps always pause; skill steps with `gate` pause for an OK after running. A `you` step that happens outside Tend (in Coupa, in the payment system) is handed off, not waited on.
- A step with no skill, or naming a skill that doesn't exist yet (the credit note before the fork), stops with `needs: { kind: 'skill' }`.
- Idempotent: if a step already finished (a retried request), advance returns the saved result without running it again.
- Review writes findings edits and flags, signals (edit, flag, accept, draft_edit), and a keeper on accept. Events for every step.
- The runner takes its skill executor, input lookup and condition model as dependencies (`RunnerDeps`), so the executor (next item) plugs in without changes here.
- 10 unit tests on PGlite against the seeded invoice workflow.

## 2026-12-26: M2 skill executor and model switch (PR #6, built in chat with Manish)
- `src/lib/ai/models.ts`: `LLM_MODE=live` with a key uses `claude-sonnet-5-5` / `claude-haiku-5-5`; otherwise `mockModel(text)` (MockLanguageModelV4) so mock and live go through the same `generateText` + `Output.object` call.
- `src/lib/skills/executor.ts`: instructions = live SKILL.md + workflow preferences + the person's twin facts (work, everywhere, this skill) + limits. Findings skills (`nda`, `license`) get the document lines, PO and vendor record, and a quote check against the cited line. Draft skills write from the findings that aren't fine. `gatherInputs` treats Coupa as present only when the twin has access, so Sarah (Coupa off) is asked for the PO.
- `src/lib/skills/fixtures.ts`: mock output from the prototype (findings per document and version, long and short vendor drafts, single-skill answers).
- Runner saves `tokens_in` / `tokens_out` on skill steps.
- Decision: the short vendor email is used when preferences mention "120 words" (the Wednesday preference), as in the prototype.

## 2026-12-26: M2 chat (PR #7, built in chat with Manish). M2 done.
- `src/lib/chat/service.ts`: open a Home task, start a chat from the composer, send in a chat, pick an invoice from the AP inbox, the two-question form, review edits and flags, Keep this right, Accept, wrap-up rules, Email the vendor, wrap choices, single-skill answers and their next step. Workflow runs go through the runner and executor, so every step is saved and traced; the chat stores cards as `chat_messages` rows.
- Sarah (Coupa off) is asked for the PO: the form's answer resumes the run's `needs_input`. The form saves "Invoices are billed to ..." to her twin, so the next invoice shows it as known.
- Wrap-up: "Update the skill" is left out until M3 (only "Just this once" shows on a skill gap). "Always ask for timesheets first" saves a twin fact for the invoice skill.
- Credit note: shows the wrong-skill message; the fork arrives in M5.
- `src/components/composer.tsx` (+ and @, workflows first) is used on Home, New chat and in chats. Home task buttons call a server action instead of linking, so prefetching never creates chats.
- e2e: `tests/e2e/story.spec.ts` (Brightline from Home to the draft; Halyard from + with an edit, a flag and missing context; @ workflow and a single skill). It runs as a second Playwright project after the page tests and resets the demo around itself.
- Gotcha: Next keeps the previous page mounted but hidden, so e2e locators for shared controls (composer) need `.filter({ visible: true })`.
- Fix: the row with an open status menu is lifted above the next row (the row entrance animation gave each row its own layer).

## 2026-12-26: live mode is on in production (PRs #8, #9)
- `/api/health` now shows `llm`, the model ids and `keySet` (never the key). Production reports `llm: live`, `keySet: true`: Vercel has `ANTHROPIC_API_KEY` and `LLM_MODE=live`, so chat on production calls claude-sonnet-5-5.
- When a step fails, the chat now says why ("The check didn't finish: <reason>") so a live failure can be reported from a screenshot.
- Not yet checked: the first live invoice check on production (needs Manish to sign in and run Brightline).

## 2026-12-26: free-text replies in chat (PR #10, built with Manish)
- Manish found that typed questions ("can you summarise the task?") got a canned line: free text never reached a model.
- `src/lib/ai/prompts.ts`: the Tend assistant system prompt (who the person is, their twin facts, workflows and skills; read-only limits; plain short answers; say which control runs work). Skill steps keep their own prompt (SKILL.md + preferences + twin facts + limits) in the executor.
- `src/lib/chat/reply.ts`: the chat's cards become text the model reads (inputs, findings with final statuses and edits, wrap-up, draft) plus the document lines; one reply per message (the user message carries `awaitingReply`, claimed atomically). Tokens logged as `chat_reply` events.
- The chat shows "Thinking" and asks for the reply after the message appears, so the message is never held up by the model.
- Mock reply summarises the chat from the same context, so CI covers the path.

## 2026-12-26: M3 Update the skill with replay (PR #12, built with Manish)
- `src/lib/skills/update.ts`: `draftRule` (Haiku live, the wrap-up's suggested rule in mock), `proposeVersion` (new skill_versions row with the rule added under Rules, version line bumped), `replay` (re-checks every keeper that has a document with the candidate version), `settle` (applies only if every pinned keeper and at least 95% of the rest still match; otherwise held), `undoVersion`.
- Keepers are now real: the Brightline invoice plus four golden invoices (`GOLDEN` in fixtures: duplicate number, rate above contract, clean, changed bank). They are documents (`g-*`, hidden from the composer) and double as the live eval set.
- `NDA_BODY_V3`: the v1.3 SKILL.md without this week's rules, listing the 15 check ids so live answers compare with keepers. `checkDocument()` in the executor runs any version on any document (runs, replays, eval) and retries a malformed live answer once.
- Chat: Update the skill on a skill gap shows the replay counting up, then "N still right. Applied as v1.4" with Undo and See what it learned, or "Not applied" with what would change. Skill page: Undo on this week's live change, held versions marked, and Change it with Tend (describe a change; same replay path).
- Links from workflow and skill pages (Run, Try it) open New chat with the workflow or skill filled in; Try it now on Home opens the task.
- Production: `scripts/db-setup.ts` reloads the demo story once if its seed predates the golden invoices.
- Watch on live: replay compares statuses exactly, so a noisy live answer can hold a change. The eval will show how often.

## 2026-12-26: M3 done: cost, conditions, tools, required inputs, live eval (PR #13)
- Cost: `PRICES` and `costOf` in `src/lib/ai/models.ts` (list prices checked 26 Dec: Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50 per million tokens). Saved on `run_steps.cost`; the review card shows tokens and cost; chat replies log cost and tools used.
- Unknown "Only when" conditions go to Haiku in live mode (`evaluateCondition`, logged as `condition_model`).
- Chat replies have read-only tools (`src/lib/ai/tools.ts`); payments come from a small ERP fixture (`PAYMENTS`).
- Missing context: "Make it required in Vendor invoices" on the wrap-up; the next run then stops and says the log is needed. The form only answers the PO question.
- Live eval: `scripts/live-eval.ts` + manual GitHub Action "Live eval". Needs Manish to add `ANTHROPIC_API_KEY` as a repository secret to run it.

## 2026-12-26: M4 overnight run (PR #14, built with Manish). M4 done.
- `src/lib/night/index.ts` `runNight`: reads the day's runs and unprocessed signals; scrubs names, amounts, accounts and invoice numbers (`scrub`); sorts into skill gap / preference / missing context / one-off / keeper (rules in mock, Haiku live); drafts invoice-skill rules from the gaps (after-hours from a rate edit, Treasury from a bank flag), saved as consecutive proposed versions (`proposeChain`), replayed against keepers; writes suggestions for the morning (skill fix, the 120-word preference, the travel question, a tip for Mike, the keeper note); archives yesterday's notes; moves the demo day. Never applies anything.
- `src/lib/night/proposals.ts`: accept (Coupa access, preferences, skill fix via `applyChain` + Halyard re-run in Sarah's chat with the Treasury card + a note for Mike, workflow suggestions: timesheet required, Treasury step, auto-run statements), reject, answer a question, undo a skill fix.
- UI: Run overnight in the sidebar with the overlay (scrolls when long); Things to improve on Home and suggestions on the workflow page are actionable (Accept, Not now, See it, Undo, two answers for questions).
- Keepers leave out checks that were flagged without an edit (the flag says it's wrong, not what's right).
- `/api/night` needs `Authorization: Bearer CRON_SECRET`; it moves the demo day only with `?advance=1`. Decision: no Vercel cron is scheduled, so the story never changes under someone presenting it.
- e2e: Monday to Wednesday through the UI (Brightline, night, Halyard edit and flag, night, accept the fix, see the Treasury re-run).
- Left for later: the twin's Activity tab still shows the seeded week.

## 2026-12-26: M5 onboarding, editing, fork, create, auto-run (PR #15, built with Manish). M5 done except Adoption picks.
- Credit note: the wrong-skill card offers "Fork Check a vendor invoice into a credit-note skill" (`ensureCreditNoteSkill`: new skill v1.1, not yet checked, step 1 of Credit notes, added to Sarah's skills); "Check the credit note with it" runs the Credit notes workflow; accepting saves a keeper toward the 3 it needs. `LICENSE_CHECKS` / `LICENSE_BODY` in fixtures.
- Workflow editing: Edit steps on the workflow page (`?edit=1`): add a step anywhere, edit, move, remove, then Save steps (`saveWorkflowSteps` replaces the rows). The step form has who does it, which skill, only when, produces, wait for my OK.
- Create workflow (`/workflows/new`, blank or `?from=` a suggestion): describe, Draft the steps, edit them, inputs (toggle required), sources, Create workflow.
- Create a skill (`/skills/new`): fork, describe (Sonnet drafts the SKILL.md when live, a template in mock), or paste a SKILL.md (front matter read with gray-matter).
- Onboarding (`/onboarding`, from a Home card while the twin isn't set up): connect, scan, your work (untick, add), skills per workflow, three habits; finishing marks the twin onboarded.
- Auto-run: flagging a missed issue while auto-run is on pauses it. Thursday's Ready for you items are still the seeded ones.
- e2e: onboarding, Wednesday fork and credit note check, auto-run into Thursday, editing steps, creating a workflow and a skill.
- Left: Adoption's Featured on Home and Alex's picks; the twin's Activity tab still shows the seeded week; the M6 polish list.

## 2026-12-27: Core AI picks on Home; M6 mobile, loading, error and empty states (PR #16). M5 done.
- Core AI picks: `demo_state.picks` (migration 0002, defaults from the prototype: Operations gets Match a vendor statement). Alex's selects on Adoption > People and opportunities save (`setTeamPick`, with a Saved pill) and can feature nothing. Sarah and Mike see "Featured for Operations" in Home's right rail with Try it now (when a task on Home uses the skill) or See the skill. Alex doesn't see it.
- Decision: the prototype only had the picker, so where the pick shows on Home is ours: a small rail panel, kept even when it repeats "Next: try" at the bottom, because it is the visible result of Alex's choice.
- Mobile pass (390 px, every page and a chat run): task buttons no longer slide off the left edge, the workflow page stacks to one column (a later CSS rule was overriding the breakpoint), long input chips wrap, tab rows scroll instead of overlapping, suggested workflow cards wrap, the chat header puts the progress stages on their own scrolling row. The top bar shows the persona and demo day; the menu closes on a tap outside, on Escape, and when you switch persona.
- Loading: `PageLoading` placeholders (title when known, pulsing blocks) for every page's Suspense fallback.
- Errors: `(app)/error.tsx` (This page didn't load, Try again with Next 16's `retry`, error reference), `(app)/not-found.tsx` for missing workflows, skills and chats, and a root not-found for unknown URLs.
- Empty states: Home with no tasks ("You're all caught up"), a skill's Examples tab with no keepers.
- Fix: the auto-run answer ("Auto-run is on...") stays on Home after the refresh hides the question (the story test was racing it).
- e2e: `tests/e2e/m6-mobile.spec.ts` (pages fit a phone, menu, not-found pages); the story test covers picks from Alex to Mike's Home and back.

## 2026-12-27: demo reset link and video script (PR #17)
- `/reset` (route handler, behind the password gate): resets the demo to Monday, sets the persona (`?as=mike|alex`, default Sarah), redirects to Home. Signed-out visitors are sent to `/login?next=/reset` and come back to it after the password (`safeNext` in `src/lib/auth.ts` keeps `next` to paths on this site).
- `docs/VIDEO.md`: a 4-minute script in 8 scenes (Monday Brightline run, first night, Tuesday Halyard correction, overnight replay, Wednesday fix accepted and Treasury re-run, credit note fork, auto-run into Thursday, Alex's view and picks), with on-screen steps and voiceover. README points to both.
- Decision: the reset is a GET link so it can be pasted in a calendar invite or a recording checklist. It never appears as a `<Link>` in the app, so nothing prefetches it, and link previewers hit the sign-in page.
- Production check for PR #16: Vercel status on the merge commit was success. This run couldn't open `/api/health` (the fetch permission request timed out, as on 26 Dec).
- e2e: the story test opens the reset link signed out, signs in, and lands on a fresh Monday; then `?as=mike`. Unit test for `safeNext`.

## 2026-12-27: the twin's Activity tab is real (PR #18)
- `src/lib/activity.ts` `buildActivity`: this week's runs for the persona (Ran <workflow> on <title>, Checked <title> automatically, with waiting/needs-input/failed endings) and each finished overnight run (how many suggestions it left for this person), newest first, nights after the day they read. The Treasury ticket row and the seeded start of the week stay below.
- Times are shown in New York time (the made-up firm's office), so they read the same wherever the demo is presented; nights show "Night".
- Production check for PR #17: Vercel status on the merge commit was success; `/api/health` not opened this run (fetch permission timed out).
- Tests: unit (`tests/unit/activity.test.ts`); the overnight story test checks Monday's and Tuesday's runs, Wednesday's re-run, a night and the Treasury ticket on the Activity tab.

## 2026-12-27: live eval attempted; backlog otherwise done
- Dispatched the "Live eval" action on main (run 52032433194). It stopped at once with "live-eval: set ANTHROPIC_API_KEY": the repository secret is still not set, so nothing was sent to the model and nothing was spent. M6's last item stays open.
- Production check for PR #18: Vercel status on the merge commit was success. `/api/health` not opened: the fetch permission timed out and the shell's network allowlist refuses the host.
- Every other backlog item is ticked. Until the secret is added, scheduled runs have nothing left to build.

## 2026-12-27: live eval recorded. M6 done.
- Manish added the `ANTHROPIC_API_KEY` repository secret; the "Live eval" action ran on main (run 52057920675). Results in `docs/eval/live-eval-2026-12-27.md`.
- 17 of 44 checks match (39%), 0 quote failures, $0.17 for six invoices, about 15 s each.
- Most misses are "couldnt" because the check prompt lacks reference data: vendor records for three golden vendors, past invoices or payments (duplicate check), the company's entities, contract rates and standard terms. Production chat uses the same prompt, so live checks will say "couldn't check" on these too.
- Real differences in judgment: new bank details come back red, not amber; Halyard's PO, tax and extra charges come back amber, not fine.
- Possible follow-up (not in the backlog): give the check the reference data (vendor records for every vendor, past invoices from the payments fixture, entities, contract rates, standard terms), then re-run the eval.

## 2026-12-27: onboarding icons fixed
- Manish's screenshot: on onboarding's Connect step the Email icon filled the whole card. Icons inside list rows had no size rule, so the SVG grew to the row's width. `Icon` now carries a 1em default size (CSS rules that size an icon still win), and list-row titles size their icon to 16 px.
- e2e: the onboarding story checks that no icon on Connect or Your work is wider than 32 px.
- Proposed to Manish, waiting on his answers: reconciliation (cash breaks) as Sarah's core job, one skill per piece of work, "My work" for Workflows, "Learn from today" for Run overnight, a richer onboarding.

## 2026-12-27: Arize AX tracing (M7)
- `src/lib/ai/tracing.ts` + `src/instrumentation.ts`: with `ARIZE_SPACE_ID` and `ARIZE_API_KEY` set, every model and tool call becomes an OpenInference span sent to Arize AX (`@vercel/otel`, `@ai-sdk/otel`, `@arizeai/openinference-vercel`). Project from `ARIZE_PROJECT_NAME`, default `tend`. Off without the keys, so tests and CI send nothing.
- Every `generateText` call has a `functionId` (`skill-nda`, `skill-reply`, `chat-reply`, `draft-rule`, `draft-skill`, `night-sort`, `only-when`) so traces group by job.
- `/api/health` shows `tracing: arize|off`.
- Checked locally: with fake keys and a local collector, a mock model call exported 3 requests carrying the `space_id` and `api_key` headers. Unit test: tracing stays off without both keys.

## 2026-12-27: Arize headers fixed; trace check
- No traces reached Arize: the exporter sent the keys as `space_id` / `api_key`, but Arize reads `arize-space-id` / `arize-api-key`. Fixed, and values are trimmed (a pasted newline breaks auth).
- `/api/trace-check` (behind the password gate): sends one span from a mock model (no Anthropic cost), waits for the export, and says whether Arize accepted it, or the error it gave.
- `/api/health` shows `tracingLastExport` (time, spans, ok, error) for the server that answers.
- Every model call sets `telemetry.isEnabled` explicitly.
- Checked locally against a fake collector that accepts only the new headers: accepted case and refused case (shows "Unauthorized").

## 2026-12-27: Arize auth: both header spellings, EU endpoint, credential hints
- Trace check on production returned `Forbidden` (403) with the `arize-space-id`/`arize-api-key` headers. Arize's docs use both spellings (`space_id`/`api_key` in most guides, including the Vercel AI SDK one; `arize-*` in a newer page), so the exporter now sends both. Values are trimmed and stripped of surrounding quotes.
- `ARIZE_OTLP_ENDPOINT` is documented for EU accounts (`https://otlp.eu-west-1a.arize.com/v1/traces`).
- `/api/trace-check` shows masked credential hints (first 4 characters and length of the Space ID, length of the key, whether quotes were pasted) and, on 401/403, what to check.

## 2026-12-27: Mem0 memory for the twin (PR #26, built with Manish)
- `src/lib/ai/memory.ts`: `MemoryStore` with a Mem0 implementation (hosted, `MEM0_API_KEY`) and a local stand-in. Chat turns and corrected reviews are saved; relevant memories are added to chat replies and skill steps in runs (not replays or the eval). Twin page lists them with Delete; Reset clears them.
- Scrubbing: amounts and account numbers removed before sending. Fixed: the amount pattern used to swallow the comma after an amount (also in the night scrub).
- `/api/memory-check` to verify Mem0 on production (this workspace can't reach api.mem0.ai).
- Manish set `MEM0_API_KEY` in Vercel on 27 Dec.

## 2026-12-27: Web search and fetch, memory tools, PDF uploads (built with Manish)
- Chat replies get Anthropic's web search and web fetch in live mode (max 3 each per reply; fetch only opens links already in the chat). Sources show under the answer; searches are counted in the reply's cost. Skill steps stay without tools.
- `remember`, `recall`, `forget` tools on Mem0: "remember that…" saves the sentence as written; "forget…" deletes only the person's own memories. Turns that use them aren't also sent for extraction. Mock mode handles both, so the e2e test covers them. Fixed: Delete on Your twin now checks the memory is the person's own.
- PDF uploads (`src/lib/documents/upload.ts`, migration 0003): text extracted with `unpdf` into numbered lines, the PDF kept and sent to Claude with them. Haiku reads vendor, kind and PO (heuristics in mock). The inputs check says when the PO isn't in Coupa or the vendor is new. Mock mode returns placeholder findings.
- Not checked live from this workspace (no key): web search/fetch calls and a live check on an uploaded PDF. Try both on production.

## 2026-12-27: v2 spec and M8 visual system (built with Manish)
- Wrote the v2 spec with Manish over several iterations: docs/SPEC-V2.md (also the "V2 spec" tab of the spec doc). Milestones M8 to M15 in BACKLOG.md.
- M8: dark-first theme (tokens in tend.css are light-dark(light, dark); html defaults to data-theme=dark; Light theme / Dark theme toggle in the sidebar, saved in localStorage and applied before paint). Geist Sans and Mono from the geist package (no Google Fonts requests). Numbers in mono. The Ring component (class tendring: Tailwind already has a ring utility) on the workflow list.

## Next
- M9: reconciliation data. This is the big one: the seed, fixtures and the e2e story all change. The prototype is the source of story data today; for v2 the seed can be written directly in src/db (note it in CLAUDE.md when done).

- All milestones are done. Recording the video is for Manish (script in `docs/VIDEO.md`). Candidate next item: reference data for the invoice check (see the live eval entry).

## Production
- Production URL: https://tend-eta-six.vercel.app (confirmed 26 Dec: ok, database neon, 3 personas, 6 workflows, 49 tasks). After each merge, open `<production URL>/api/health` and check `database` is `neon` and `ok` is true.

## Needs Manish
- Vercel's daily deployment limit was reached on 30 Dec at 16:34 UTC ("Deployment rate limited — retry in 24 hours") after a day of back-to-back autopilot rounds plus the hourly runs. Production was fine throughout (#77 served until the limit lifted). The limit looks like a rolling 24-hour window rather than a 24-hour lockout: at 17:43 UTC #80's push deployed, #80 merged and production deployed it (with #79's change), and 12 minutes later #81's push was refused again. Pushes pass as older deployments age out. To keep it from recurring: fewer rounds a day, or skip Vercel preview builds for `autopilot/*` branches (a Vercel setting, so yours to change).
- "Since yesterday" on Home (autopilot roadmap round 10, not built): from Tuesday, a line at the top saying what changed overnight (Northbridge replied about the $18,400 wire, the 2 December dividend still unanswered, Monday's match saved as an answer). It would add new content to Home in the Tuesday to Thursday demo and repeat what Today and Things to improve already list, so it's your call whether the demo wants it.
- Sample team numbers disagree between Alex's Home and Adoption (autopilot run 5 left them alone because the deck or demo script may quote them). Home's "Operations this week" says 31 of 41 people used Tend, lessons "of 41 using Tend", 13 workflows on their own across 9 people, 2.1 days from a flag to a fix. Adoption's ladder says Operations has 24 eligible people (4 trusted to run), Active people is 41 of 63 across all three teams, and Flag to fix is 14 h. The spec's Alex onboarding says "41 of 63 people use Tend; 6 workflows run on their own" for Operations. Pick one set: either Operations is 63 people (then Adoption's ladder and the 41 of 63 headline are Operations only), or Adoption's 24 eligible is right (then Home becomes about 20 of 24, lessons of 20, workflows across 4 people). Flag to fix should read the same on both, or name its period.
- To turn on tracing: create a free Arize AX account, then in Vercel (Settings > Environment Variables, Production) add `ARIZE_SPACE_ID` and `ARIZE_API_KEY` from Arize's Settings > API keys, and redeploy. `/api/health` then shows `tracing: arize`.
- Optional, so the loop can confirm production after each merge: allow `tend-eta-six.vercel.app` in the session's network settings on claude.ai (Settings > Capabilities).
- Who may change a workflow someone else runs (autopilot run 55): every workflow is Sarah's, and Mike runs Daily cash breaks every day for Fund C. The Settings tab and step editing are now owner-only (the server already ignored non-owners' settings; the page now says "Only Sarah, who owns it, can change its steps and settings"). But Lantern's "Add a rule: wait until 07:30" in a chat still adds the rule to the workflow for whoever presses it, Mike included. Pick one: colleagues who run a workflow can change its rules (then Settings opens up for them too), or only the owner (then Lantern in a colleague's chat offers to ask the owner instead of adding it).
- Tracing still returns 403 (refused credentials). Open `/api/trace-check` on production and share what it says (it shows masked hints, never the key). Usual causes: the Space ID copied from the wrong place (use the ID from Space Settings, not the space name), a key from another space, or an EU account (set `ARIZE_OTLP_ENDPOINT`).
- Work left half done carries over? (autopilot run 63): Today shows one day's items, so a statement left waiting for review on Monday (or a position file's answer not accepted) is gone from Home on Tuesday. It isn't lost: the workflow page counts it under "need you" and links to its runs, and the chat is in Recent chats. Carrying it over ("From yesterday: Northbridge statement, waiting for your review", only when something was left open) would add lines to Home on later days, so it's your call, like "Since yesterday".
- Alex's "Feature it for Operations" (autopilot run 69): Monday's Where to act says "Position breaks: 22% done with a skill in Operations" with Feature it for Operations, but Match position breaks is already the default Core AI pick for Operations, and Sarah's Home shows it as Featured. The story's picks test clicks that link and features something else, so it's yours: change the default pick (to nothing, say), or have the item say it's featured once it is and offer See how it's doing.

## 2026-12-27: M8 design refresh (Vercel and Mem0 cues)
- Tokens are now monochrome (black and white, neutral greys) with one violet accent kept for what Tend did; primary buttons are ink on paper.
- Corners tightened (6, 8, 10 px); the content area sits on a 20 px dot grid; sidebar and section labels are mono, uppercase, in brackets.
- New `src/components/dot-field.tsx`: a canvas dot matrix that waves in from the left, then a few violet points pulse. Used behind the Home header (dots weighted to the right, away from the text) and the sign-in page (weighted to the edges). Respects reduced motion.
- Tested: typecheck, lint, 78 unit, 28 e2e. Fixed a phone overflow from the header's negative margin.
- Next: M9 (reconciliation data).

## 2026-12-27: M9 reconciliation story (most of it)
- The demo now tells the v2 story: Sarah is a reconciliation analyst for Fund A. Workflows: Daily cash breaks (the hero), Position breaks, Questions from the desk, Month-end cash tie-out, Corporate action breaks, Weekly aged-breaks review; spotted work: Settlement instruction changes, Broker commission checks.
- Monday: Northbridge Custody statement, 12 lines (9 matched, 2 explained, 1 open wire). Tuesday: Halden Prime statement, where Tend calls a $1,240 FX fee "timing", a wire uses new settlement instructions, and the EUR statement is late. Wednesday: the fix (check for an FX fee before calling timing; instruction changes go to Treasury) is replayed against saved answers and accepted; the Larch Mining split forks the cash skill into Match corporate action breaks.
- Statuses read Matched, Explained, Open. "Keepers" are "saved answers" in the UI. "Auto-run" is "On its own".
- The prototype rule is retired (Manish, 27 Dec): seed data is edited directly; `seed:extract` and its script are removed. CLAUDE.md updated.
- Internal ids are unchanged to keep this PR reviewable: skill `nda`, documents `larkspur`/`corvane`/`license`, tables `purchase_orders` (now ledger accounts) and `vendors` (now counterparties). Renaming them is a backlog item.
- Chat lookup tools renamed: `lookupLedgerAccount`, `lookupCounterparty`, `lookupSettlement`. New upload fixture `tests/fixtures/corvid-statement.pdf`.
- Tested: typecheck, lint, 78 unit, 28 e2e.
- Still open in M9: remove Mike (page tests use his data, so this needs a new way to keep page tests off shared state).

## 2026-12-27: M10a sidebar, Access, Next day, new Home
- Sidebar: Home, Workflows, Access, then New chat. `/twin` redirects to `/access`.
- Access (`src/components/access-client.tsx`): Connections (switches, which workflows use each), Permissions (Read / Draft / Never, and each workflow's stage), What Tend knows (facts and Mem0 memories), Activity. `?tab=knows` opens a tab.
- Next day replaces Run overnight. The demo controls are marked as such in the sidebar.
- Home: header sentence; Today as one list with state chips; Next lesson (`src/lib/lessons.ts`, a simple picker until M15); What Tend learned (time-stamped); Your progress (`progress()` in stats: minutes with Tend, workflows in use, fixes taught, private percentile shown only in the top half); the work cloud (`src/components/work-cloud.tsx`, SVG). Monday shows the cloud first; Tuesday on, Today first.
- The old Impact block ("This week with AI") is gone from Home; `impact()` stays for now (the Workflows page and tests use parts of it).
- Tested: typecheck, lint, 78 unit, 28 e2e.
- Next: M10b (Today actions in place, cloud Lanes and Week views, Alex's team Home, removing Mike), then M11.

## 2026-12-27: M11 to M15 (first versions)
- M11 workflow page: the flow stays on the left; the right pane has Overview, Runs, Improve (for everyone, your preferences, history) and Settings (Prepare ahead, rules on the inputs with a suggested rule, limits). Autonomy path in the header. Accepted improvements show "New in v1.x" in the flow. New columns `workflows.input_rules` and `workflows.prepare_ahead` (migration 0004).
- M12: feedback bar after every accepted review (Yes, Partly, No, reasons; stored in `run_feedback` with a cause). Lantern opens in chat when a run gets stuck (the late EUR statement): what happened, what to do (draft a query, add a 07:30 rule, ask), why, learn more. The night's fix mentions what she flagged.
- M13: create a workflow from the team's procedure (paste an SOP; `src/lib/skills/sop.ts`, Haiku live, rules in mock) with questions for vague words; try a draft on past examples before turning it on.
- M14: onboarding is a five-beat story (the idea with the dot field, connect, the reveal in lanes, what Tend can do, it gets better); it can end by opening this morning's statement.
- M15: lessons come from the person's data (`src/lib/lessons.ts`): eight lessons, levels, done counted from signals, Prepare ahead is lesson 7. Alex's Home shows where people get stuck and lessons by step.
- Calls made while Manish was away: Lantern opens inside the chat (fixed panel on wide screens) rather than as a global side panel; the lesson picker is rule-based, not model-based; input rules are shown and editable but not yet enforced by the runner; Mike is still in the demo.
- Tested: typecheck, lint, 85 unit, 28 e2e (story extended with Lantern, feedback, trial, SOP, Prepare ahead, New markers).

## 2026-12-27: polish and full sweep (after M15)
- Workflow page: runs made during the week showed an empty date and result ("."). They now show the day and a plain result (Finished, Stopped and asked for an input, Waiting for your review).
- Lantern's fixed panel on wide screens sits below the chat header instead of over the stage bar.
- New read-only e2e sweep (`tests/e2e/m8-sweep.spec.ts`): 12 pages in dark, light and on a phone, with no page errors and no sideways scroll. All green.
- Removed `scripts/tmp` (screenshot capture for the deck).
- Deck for Diana: "Tend: from repeated work to adopted AI" (Claude Slides, private, 17 slides): https://claude.ai/artifact/1idUCso9TXdjTdJjSvmE7X
- Still open: M10b (Today actions in place, J/K keys, cloud lanes and week views), removing Mike, enforcing input rules in the runner, renaming internal ids, Arize 403.

## 2026-12-28: Home order, moving work map, Today actions, input rules (built in chat with Manish)
- Home order: header, composer, Your progress, then Today beside the rail (Next lesson, What Tend learned, Featured for Operations), then Your work. The set-up card is a slim bar.
- Your work moves: bubbles drift, dots show new work arriving (violet where Tend handles it), the fill is a moving water level, and faint lines with flowing dashes join work that shares inputs. All motion stops with reduced motion. Keyboard focus wins over the pointer for the info card.
- Map, Lanes (daily, weekly, monthly, now and then, with hours and share) and Week (Mon to Fri, filled when done with Tend) views.
- Today: open an item in a side sheet (what Tend will do, the workflow's steps, the tip), Later today and Not mine with Undo (new `started_tasks.state`, migration 0005; logged as `task_set_aside` events), J/K and Enter, Escape closes.
- Input rules are enforced by the runner (see ARCHITECTURE). The Lantern rule "wait until 07:30" now stops a run while a statement is missing.
- Alex's Home: Operations this week (team totals only).
- Calls made: Mike stays for now (page tests rely on his data); internal id renames stay deferred (no user-visible change, large migration).
- Tracing: the exporter sends every header Arize's own SDK sends; a 403 means Arize refused the credentials. See "Needs Manish".

## 2026-12-28: Workflows list simplified
- My workflows is now one simple list: name with how often and where it comes from, the skill(s), step count (and "1 step has no skill" when there's a gap), done with Tend this week, health, Run. The whole row opens the workflow; the step-by-step detail lives on its page.
- Removed the step chain, the legend and the Add a workflow card (Create a workflow in the header, and a link under the list). Spotted work is a one-line bar with Set it up and Not mine.
- On a phone each row stacks into name and Run, skills, then coverage and health.

## 2026-12-28: Lantern you can open, clearer spotted work
- Lantern now has three ways in: it opens by itself when a run stops or an input is missing (as before); a "how do I…" question in chat opens it with where that lives in Tend; and a Lantern button opens it on any chat or workflow page (also `?`). The button shows a pulsing dot when Lantern closed with something still open for the run.
- Chat: `askLantern` reopens the latest Lantern, or writes one for the run in view. Stuck triggers still fire once per run. The chat column moves left while Lantern is open on wide screens.
- Workflow page: Lantern explains the workflow from its runs and suggestions (no model call), with links to settings, runs, fixes and the skill.
- Spotted work on My workflows is a clear row: what it is, the evidence, how many steps, Set it up and Not mine as buttons.

## 2026-12-28: QA pass (Manish away; calls logged here)
Swept every page as Sarah, Alex and Mike, Monday to Thursday, dark, light and phone (48 screens, no page or console errors). Fixed:
- Workflows list: a workflow Tend already did this week said "No runs yet" next to "1 of 1 this week". It now says "Ran this week".
- Workflow page: "Needs attention: 1 suggestion" sat over "Nothing right now". It now says there are no problems and links to the suggestion.
- Workflow page: a workflow with no runs showed "— typical". It now shows the time by hand, or nothing.
- Home: the "Let Daily cash breaks run on its own?" card quoted numbers that didn't match the autonomy rule. It now cites the rule (19 of the last 20 accepted, no misses in 14 days) and says you can step back at any time.
- Narrow pages (Access, Create a workflow, a skill, New skill) now start at the same left edge as Home and Workflows instead of floating in the middle.
- Bug: running an item you had put off until later left it in Later today. Starting it now marks it started (unit test added).
- Call: the autonomy ask still jumps from review-at-the-end to on its own, because the story and tests depend on it; the copy now justifies it with the rule.
- Accessibility: new `tests/e2e/m9-a11y.spec.ts` runs axe (WCAG 2 A/AA) on nine main pages in dark and three in light; the story test checks the chat review too. Fixed the two serious findings: the work map was an image role holding links (now a group), and the workflow list rows had no list item role.
- Run and Try land somewhere useful: Run on a workflow page opens the chat with that workflow picked, today's item for it highlighted first, and a line saying what to do (or that nothing came in today). Try on a library skill that isn't in her skills yet now picks it in the composer instead of silently dropping it.

## 2026-12-28: Finish the open M9 and M10 items
- Readable addresses: workflow and skill pages now live at their names (`/workflows/daily-cash-breaks`, `/skills/match-and-explain-cash-breaks`). Old id addresses still work: the proxy redirects them (308) before anything renders, so there's one address per page. Internal ids are unchanged. Map in `src/lib/slugs.ts` (unit tests).
- Mike is gone from the switcher: the demo shows Sarah and Alex. His data stays as a teammate's (Alex's team totals, page tests). Tests view as him by setting the persona cookie, or `/reset?as=mike`.
- Today rows: pressing Run shows the steps on the row while Tend opens the run (it stops at the steps it does before anyone is needed), then opens the chat. Waiting items with nothing to run get Chase: a short note to whoever has it, with Copy. Tend never sends it.
- Tests: 93 unit, 34 e2e (new: Chase, readable address on the workflow link, switcher shows Sarah and Alex).

## 2026-12-29: Last buildable items
- The ring (share done with Tend) now sits beside "6 of 10 this week with Tend" on the workflow page header and "3 of 6 workflows in use" on Home. Header numbers use the mono face like the rest.
- Live eval (`scripts/live-eval.ts`) runs Match and explain cash breaks on every saved answer (the Friday Northbridge statement and the four saved statements: 26 checks) instead of the old invoice documents. `npx tsx scripts/live-eval.ts --dry` lists them with no key and no model call.
- Backlog: everything buildable is done. Open items need Manish: approval actions (consent decision), Arize credentials, and `ANTHROPIC_API_KEY` as a repository secret for the live eval.

## 2026-12-29: Chat experience and harness
- Replies stream: `POST /api/chat/[id]/reply` sends status ("Reading the chat", "Using 2 things Tend remembers"), a plain label for each lookup ("Checking the fund ledger"), then the words. The page shows the steps with a pulse, then the text with a caret, then the saved answer.
- Sending feels instant: the composer clears at once and your message shows before the server answers. Stop ends a reply where it is (a `chat_stop` flag, so it works on any server); leaving the page doesn't stop it.
- Replies render lists, numbered steps, bold and code; "line 6" opens that line in the document. Each answer has Copy, shows which lookups it used and how many memories, and the last one offers two or three follow-up questions that send on click. Failures say so plainly with Ask again. The view stays put if you scroll up, with a Latest button.
- Harness (see `docs/HARNESS.md`, with sources): stable instructions and the document are cached (three breakpoints); the day and memories moved to the newest message so the prefix never changes; long chats keep 14 turns verbatim and shorten the rest; only the latest review goes in full; memory search uses the question plus the chat title and dedupes against saved facts; tools return short results and say what to try on a miss; skill steps cache their instructions too. `chat_reply` events log cache reads and writes.
- Tests: 99 unit (new `tests/unit/harness.test.ts`), 35 e2e (new `tests/e2e/m10-chat.spec.ts`).

## 2026-12-29: Lantern audit, Adoption, onboarding and motion
- Lantern audit (`docs/LANTERN-AUDIT.md`): ten real situations. Fixed: a stuck run for any missing input offered the EUR query and quoted Halden (now diagnosed from the run: the ledger gets "Connect the fund ledger"); an input rule holding the run now quotes the rule; "Ask about this run" counts the run's own findings instead of a script; "Add a rule" writes to the run's workflow; a how-to question no longer gets two answers (Lantern, or the model, not both); nine how-to topics instead of three; work questions ("how do I calculate…") go to the model. New: "Did this help?" and "got the run through" (`lantern_feedback`, `lantern_resolved`).
- Adoption page rebuilt: KPI tiles with sparklines, the adoption ladder by team, coverage heat grid by workflow and week (empty weeks hatched apart from zero weeks), outcomes as before/after, funnel with the reason at each drop, return-rate cohorts, the fix loop, a Lantern tab with live numbers, and How we measure: for each number, where it comes from in practice, where it goes wrong, and how we handle it (`src/lib/adoption-measures.ts`, `docs/ADOPTION-MEASUREMENT.md`). Live tiles count from this demo's event log (runs, accepts, feedback, chat answers and cache hits, Lantern). Every chart has hover and keyboard tooltips and a table view; the ordered ramp was run through the dataviz validator for both themes.
- Onboarding redesigned: segmented progress you can step back through, two-column steps with a visual each (four weeks of work lighting up into patterns, connection cards with what Tend never does, counted scan results, a Tend/You split with time per item, the improvement loop as a ring), and each step settling in.
- Motion across the app: pages settle in, buttons press, tab underlines slide, Today rows rise in, toasts rise, Lantern and the side sheet slide in, loading placeholders shimmer, Home's numbers count up. Text stays fully opaque while it moves (axe checks contrast mid-animation), and everything stops with reduced motion.
- Tests: 100 unit, 36 e2e.

## 2026-12-30: Autopilot run 1 (Home and Today)
- Fixes taught still count the day after (the night archives accepted suggestions); Next lesson no longer goes back to "Accept your first improvement" on Thursday.
- Right after a correction, Next lesson and the fixes tile say the fix is drafted overnight instead of pointing at a fix that doesn't exist yet.
- Today's count matches the header ("3 for you, 2 waiting on others"); "Same as your usual" at exactly the usual minutes; no repeated source name on the waiting $1M break.

## 2026-12-30: Autopilot run 2 (Chat and harness)
- Follow-up suggestions under a reply leave out questions already asked in the chat.
- "lines 4 and 7" in a reply links each line on its own.
- Mock replies answer the suggested questions from the review, citing lines (CI and local runs).
- Tests: 107 unit, 37 e2e.

## 2026-12-30: Autopilot run 3 (Workflow page)
- Runs made in the demo now say what happened: reviewed or waiting for review, what Sarah changed or flagged, a draft waiting for her OK, inputs found or missing (`src/lib/run-summary.ts`). A corrected run counts as "Needed a fix"; a run waiting for her shows "Needs you". Each links to its chat.
- Tests: 111 unit, 37 e2e (story extended).

## 2026-12-30: Autopilot run 4 (Lantern)
- When the 07:30 rule holds a run, Lantern says Tend is waiting as the rule asks, offers "Change or turn off the rule" (settings) instead of adding the same rule again, and explains why the rule waits. "Ask Tend about this run" names the rule. The workflow's runs say "Held by your input rule until the EUR statement arrives".
- Lantern only offers the 07:30 rule for a late statement when the workflow doesn't already have it on; "Add a rule" switches an existing rule back on.
- Lantern on the workflow page points at what needs Sarah now: an open problem, then runs waiting for her (with Open the chat). A run that needed a fix last week and was learned from no longer reads "Something needs you here". "ran 1 times" reads "ran once".
- How-to matching: "stop it waiting for the EUR statement" gets the settings (no offer to add a rule), "where can I see the fixes" gets the fix history, and a question about a statement ("where is the Halden statement?") goes to the model instead of the "run work" answer.
- Tests: 112 unit, 38 e2e (new story test for the held run).

## 2026-12-30: Autopilot run 5 (Adoption)
- Adoption's live figures follow the page's own rule (show the denominator, no percentage on a handful): one accepted run reads "1 of 1 runs accepted", not "100%"; from 5 it reads "80%" with "(4 of 5)". Same for "Was this right?", Lantern's Helped and Got the run through. Plurals fixed ("1 how-to question", "1 workflow run"); no answers yet says so instead of a dash and "(0 answers)".
- A workflow Tend already did this period with no run kept yet (Weekly aged-breaks review) no longer says "No runs yet" beside "1 of 1 this week with Tend": the band says "Ran this week.", Recent runs and Lantern say so too (matching the Workflows list).
- Tests: 116 unit, 38 e2e (story Monday checks the live tiles; the workflow page test checks the aged-breaks band).

## 2026-12-30: Autopilot run 6 (Onboarding)
- Skip for now no longer finishes setup: it goes to Home and the "Set up Tend for your work" card stays, as the spec asks (skip at any point, pick up later from Home). Skip shows on every step before the last.
- Each step starts at the top (on a phone the next step used to open mid-page). Corporate action breaks shows its real count in "Now and then" instead of "~1 a week"; the loop example reads "For example" instead of "Tuesday" on Monday's setup; step 4's button says "See how it gets better"; the phone progress shows numbers only so the current label no longer clips.
- Tests: 116 unit, 39 e2e (new phone test for step scroll and Skip; story checks the tile and button).

## 2026-12-30: Autopilot run 7 (phone and light theme)
- Workflow page on a phone: the steps no longer stay stuck over the tabs below them (the sticky column is desktop-only now).
- Workflow tabs follow `?tab=`: Lantern and Needs attention links to another tab on the same page switch it; a tab picked by hand stays on reload; on a phone a link to a tab jumps to it.
- Tested: typecheck, lint, 116 unit, 40 e2e (new phone test; the story follows Lantern's "Change or turn off the rule").

## 2026-12-30: Autopilot run 8 (copy and accessibility)
- Adoption chart cells are read by screen readers (`role="img"`); the message box and Add work show keyboard focus; Home's landmarks are named apart; the new-chat page's headings are in order; the Quality table's last column has a name.
- `tests/e2e/m9-a11y.spec.ts` now covers every Adoption tab as Alex, the workflow Runs tab, a landmark/heading/table check, and keyboard focus on the composer and Add work.
- Tested: typecheck, lint, 116 unit, 43 e2e.

## 2026-12-30: Autopilot run 9 (code health)
- Removed dead code: the v1 "This week with AI" Home panel (`src/components/impact.tsx`, `impact()`, peer numbers and `barHeight` in `src/lib/stats.ts`, their unit tests), the unused `replyAction` server action (the chat streams through `/api/chat/[id]/reply`; an exported server action is a callable endpoint even when nothing calls it), and 78 stylesheet classes no screen uses any more (about 200 rules, mostly v1 workflow cards, onboarding and suggestion styles). No visible change: an e2e run that watched every page for those classes found none.
- `tsconfig.json` turns on `noUnusedLocals` and `noUnusedParameters`; a new unit test fails when `tend.css` has a class the app never uses.
- Tested: typecheck, lint, 112 unit, 43 e2e.

## 2026-12-30: Autopilot run 10 (a feature: Next lesson never loses its button)
- Home's Next lesson pointed some lessons at a task button, and a task hides once opened and belongs to one day, so the card lost its button: after Sarah opened Halden without correcting it, on Wednesday when Halden was Tuesday's, and on Thursday when the Larch split was Wednesday's. `lessonButton` in `src/lib/lessons.ts` now picks the task while it's on Home, else the chat already open for that statement ("Open the Halden chat", "Open the Northbridge chat", "Open the Larch Mining chat"), else a link (Thursday's spotted-work lesson offers "Fork a skill").
- Tested: typecheck, lint, 113 unit (new `lessonButton` cases), 44 e2e (a new story test: Tuesday, open Halden from the lesson, back to Home, the lesson opens the same chat).

## 2026-12-30: Autopilot run 14 (Lantern says where the run really is)
- Lantern opened by hand read "This run is waiting for your review" for any run that wasn't stuck or done, so after Accept it contradicted the stage bar and Today. `runStateLine` in `src/lib/chat/service.ts` now describes the run from its state (matched, reviewed with the next step, held by a rule, waiting for a named input, failed, still working, finished), and is re-read when a saved Lantern is reopened.
- With the 07:30 rule on, the rules how-to and "Ask Tend about this run" no longer offer to add it; the how-to says the rule is on.
- A question for the model closes an open how-to answer (stuck Lanterns stay). The Lantern button reopens the last Lantern about the run, not an old how-to.
- Tested: typecheck, lint, 114 unit, 45 e2e (story checks added on Monday and in the Lantern test).

## 2026-12-30: Autopilot run 15 (Adoption's live numbers wait for a decision)
- Adoption's live "runs accepted" and Lantern's "Got the run through" left runs that aren't decided yet (waiting for review, held by a rule) in the denominator, so a run Sarah hadn't reviewed read as turned down. Both now count decided runs only and show the rest as not finished (`liveRuns`, `runStanding` in `src/lib/stats.ts`).
- Alex's "Where people get stuck" no longer says Sarah forked the corporate action skill before she has.
- Tested: typecheck, lint, 117 unit, 45 e2e (story checks added in the Core AI picks and 07:30 rule tests).

## 2026-12-30: Autopilot run 16 (setup's last button opens today's statement)
- Setup's "Try this morning's statement" only worked on Monday; on later days it went to Home. It now opens that day's statement, goes back to one already open ("Continue this morning's statement"), offers "Review this morning's match" for one Tend ran on its own, and hides when there's nothing to try (`statementToTry` in `src/lib/queries.ts`).
- "Tend can do part of it" counts the cards still ticked ("The two that take you longest ..."), with a line for none. Enter adds missing work; the same work isn't added twice.
- Tested: typecheck, lint, 119 unit (new `tests/unit/onboarding.test.ts`), 46 e2e (a new story test: setup on Tuesday).

## 2026-12-30: Autopilot run 17 (the Lantern button shows Lantern on a phone)
- Below 1280 px Lantern sits in the chat, after the review. On a phone, with Sarah scrolled up to the review, the glowing Lantern button closed a panel she couldn't see, and a Lantern it reopened stayed off screen. The button now scrolls an open Lantern into view first and closes it only once it's in view; a Lantern it opens is scrolled to (`lanternOutOfView`, `showLantern` in `src/components/chat-client.tsx`).
- On a phone the status menu on a review line opens leftwards (it ran 40 px off the screen), the + menu keeps inside the screen and wraps long file names, and the night screen's moon no longer covers its first paragraph.
- Tested: typecheck, lint, 119 unit, 47 e2e (a new phone test in `m6-mobile`).

## 2026-12-30: Autopilot run 32 (the chat model sees every card)
- Skill updates from a correction (applied, held or undone), the Halden wire routed to Treasury and the corporate action fork never reached the chat model; they now do, worded as the cards are (`cardText` in `src/lib/chat/reply.ts`). The corporate action review names its own skill, not Match and explain cash breaks. Workflows and skills picked with @ go to the model by name, not id.
- Tested: typecheck, lint, 146 unit (new `tests/unit/context.test.ts`, with a guard that fails when a new card kind has no line for the model), 58 e2e.

## 2026-12-30: Autopilot run 35 (the Larch split stays on Today until it's done)
- On Wednesday, once Sarah pressed Start on the Larch Mining split, the item left Today for good: the chat runs nothing until she forks a skill, and the match it then runs wasn't tied to the item, so Home had no Continue at any point. It now stays with Continue back to its chat and says where it is: "No skill for this yet: the chat can fork one", then "Skill ready. Next: match it in the chat", then "Matched. Waiting for your review", and leaves once she accepts (`unfinishedRuns` in `src/lib/queries.ts`; `checkCreditNote` ties the run to the item). Opening it again goes back to the same chat instead of starting a second one.
- Tested: typecheck, lint, 151 unit (a new case in `tests/unit/fork.test.ts`), 58 e2e (the story goes Home between the fork and the match and comes back with Continue).

## 2026-12-30: Autopilot run 36 (Corporate action breaks counts by the month, and counts the split done with Tend)
- Roadmap round 16. Corporate action breaks said "About 1 a week" and "0 of 1 this week" on Workflows and its own page, while Home's map said "A few times a month" and the page's own line said "1 last month, 2 so far this month". It now reads "A few times a month" and "0 of 2 this month" (seed: `per` 0, `perLabel`, `cov` [0, 2]); onboarding's Now and then lane still shows the real count.
- Bug: matching the Larch split with Tend on Wednesday never counted toward the workflow ("0 of 1" stayed, Home's bubble stayed hollow, "workflows in use" didn't move), because `weekFor` only counted Daily cash breaks runs and single-skill runs. Runs of other workflows now count (`workflowRuns`): "1 of 2 this month" after the match.
- Tested: typecheck, lint, 153 unit (new cases in `stats.test.ts` and `fork.test.ts`), 58 e2e (the story checks the workflow page and the Workflows row after the match).


## 2026-12-31: Autopilot run 38 (Run workflow says what Tend can do, never another skill's answer)
- Bug: Run workflow on Corporate action breaks (from its page, Lantern's Ask, or @) showed "Using Summarize a document v1.4" and a placeholder summary with Accept, before and after the fork: a skill with no sample answer fell back to Summarize's. It now says step 2 has no skill yet and to attach the notice (before the fork), or that it will match the notice with Match corporate action breaks (after). Any skill with no sample (Review aged breaks, the HR policy skill, ...) says nothing ran, under its own name.
- Bug: after the fork, attaching the notice in another chat still said "There's no corporate action skill yet" and offered the fork again. It now goes straight to the forked skill's review.
- Bug: Sarah's own message showed a workflow by its id ("lic", "notes"); it shows the name.
- Tested: typecheck, lint, 155 unit (two new cases in `fork.test.ts`), 59 e2e (the story runs the workflow from its page before and after the fork).

## 2026-12-31: Autopilot run 42 (Lantern on the workflow page stays put; long button labels fit on a phone)
- Bug: the workflow page's Lantern scrolled away with the page (wide screens) and opened over the steps and moved with them (phone), because the page's entry animation left a transform that made every fixed panel sit inside the page. Today's side sheet had the same fault (its scrim covered only the page column). The animation no longer keeps its transform, and the workflow page's Lantern fits the screen on a phone.
- Polish: on a phone, Wednesday's "Fork Match and explain cash breaks into a corporate action skill" ran off its button. Button labels now wrap inside the button below 600 px.
- Tested: typecheck, lint, 159 unit, 62 e2e (a page test for Lantern staying in place at 1440 and 390 px; the story checks the fork's label fits at 390 px).

## 2026-12-31: Autopilot run 46 (Ask again works without a reload; a dropped answer says so)
- Bug: Ask again after a failed reply left the chat on "Reading the chat" with Send disabled until a reload (the stream hook ignored the same question id coming back). It now streams the retry.
- Bug: a stream that ends without the server's `done` (dropped connection, stopped server) now says so, with Ask again when Tend never got the question or Check again when it may still be writing, instead of spinning.
- Bug: a failure while preparing a reply (after the question is claimed) is saved as the usual error with Ask again, instead of leaving the question unanswered.
- Tested: typecheck, lint, 163 unit, 63 e2e (two new chat tests force a model error and a dropped connection; `x-mock-reply: fail` works in mock mode only).

## 2026-12-31: Autopilot run 47 (a suggestion's Accept turns on the switch Settings shows)
- Bug: accepting Position breaks' "Start the match as soon as a position file arrives" said it was done, but wrote to a column nothing reads (`workflows.auto_run`), so Settings still showed Prepare ahead Off and nothing changed. It now turns on Prepare ahead, and says so.
- Bug: turning Prepare ahead on in Settings left the same suggestion open on Home and the Improve tab, offering what was already on. It now settles it ("Already on: you turned on Prepare ahead in Settings.").
- Polish: Needs attention linked "Review 1 suggestion" twice when no run had a problem; once now.
- Tested: typecheck, lint, 167 unit, 64 e2e (two unit tests, both failing before the fix; a story test for both directions).

## 2026-12-31: Autopilot run 51 (setup never adds a workflow twice; the statement to try follows its work)
- Bug: typing work Tend had already found into setup's "Something missing?" (or walking setup again after finishing it) made a second workflow of the same name. Setup now ticks the existing one and says so; `saveSetup` (`src/lib/setup.ts`) adds only new names.
- Friction: with Daily cash breaks unticked, the last step no longer offers Try this morning's statement (a Daily cash breaks run).
- Tested: typecheck, lint, 176 unit, 65 e2e (a read-only setup page test; two unit tests failing before the fix).

## 2026-12-31: Autopilot run 52 (a link to a later tab keeps that tab in sight on a phone)
- Friction: on a phone, a tab row that scrolls sideways opened at its first tab, so a link to a later tab (Alex's Home to Adoption's People and opportunities, Lantern's links to Access tabs) left the picked tab off screen. Every tab row now scrolls itself so the picked tab shows (`useTabInView`).
- Tested: typecheck, lint, 176 unit, 66 e2e (a phone page test that fails on the old build).


## 2026-12-31: Autopilot run 53 (chat follow-ups fit the chat they're in)
- Friction: a chat where a skill answered on its own (the position file, Priya's question, a draft) now offers "Summarise where this stands", which sums up that answer and its next step, instead of "What can Tend do for cash breaks?". In mock mode the summary no longer says nothing ran.
- Copy: a corporate action notice's follow-up says notice, not statement; in mock mode its summary after Accept says to book it in the ledger, not to draft a custodian query, and a review accepted with nothing open says there's nothing to query.
- Tested: typecheck, lint, 178 unit, 67 e2e (two unit tests failing before the fix; a chat page test as Mike).

## 2026-12-31: Autopilot run 56 (an opened item stays on Today until she answers it)
- Bug: Today items answered by a single skill (matches Tend made on its own, statements by hand on Wednesday and Thursday, position files, Priya's question, drafts, all of Mike's) left Today as soon as they were opened. They now stay as Started with what they wait for and Continue back to the chat, until Accept or Not right.
- Copy: Not right on those answers is saved (a `not_right` signal for the night) instead of only showing "Tonight’s run will look at it".
- Tested: typecheck, lint, 182 unit, 70 e2e (a unit test failing before the fix; the story's Thursday extended).

## 2026-12-31: Autopilot run 57 (the workflow page sees the matches waiting on Today; Today names the live skill version)
- Friction: on Thursday with On its own on, Daily cash breaks showed nothing of the two matches Tend made on its own (they aren't runs): Lantern said "Nothing is stuck". Lantern now says the matches are waiting, with Review it on Today or Open the chat, and the band shows "2 need you" linking to Today (`matchesWaiting` in `src/lib/queries.ts`).
- Copy: Today's "Matched at 07:13 with Match and explain cash breaks v1.5" was seed text; it now names the live version (`liveMeta`), as the chat does.
- Tested: typecheck, lint, 185 unit (`wf-matches.test.ts`), 70 e2e (the story's Thursday checks Home's version and the workflow page's Lantern and band).


## 2026-12-31: Autopilot run 58 (an answer marked not right is never summed up as correct)
- Bug: after Not right on a single skill's answer, the chat model still read it as an answer waiting for her, and the mock summary said "Nothing to clear" for a rejected match and "ready, send it from your email" for a rejected draft. `cardText` now tells the model it was marked not right, and the summary says to check it against the source (or not to send the draft as it is), with no next step.
- Tested: typecheck, lint, 187 unit (two new, failing without the fix), 70 e2e (the Mike chat test marks the position file not right and checks the summary).
- Open (Ideas in the audit log): the position file's "Next: Draft a custodian query" still shows after Not right.

## 2027-01-01: Autopilot run 61 (the chat's "my last runs" lists the answers a single skill gave)
- Friction: "What did my last runs find?", offered right under a single skill's answer, listed only workflow runs, so it ignored the position file or draft she had just got; the live model's `recentRuns` tool read the same. It now lists this week's single-skill answers too, with the skill and whether she accepted or rejected them (`answerAsWork` in `src/lib/ai/tools.ts`).
- Tested: typecheck, lint, 191 unit (`recent-work.test.ts`, failing before the fix), 71 e2e (the Mike chat test asks after Not right).

## 2027-01-01: Autopilot run 63 (the night says when a run was left half done)
- Untrue copy: the Next day overlay's "Read today's runs" said "1 run, accepted with no corrections" for a statement left waiting for review, and for one stopped for an answer. A run now counts as reviewed only when it was accepted, changed or flagged; the rest read "waiting for review" or "stopped before a result" (`readRunsLine` in `src/lib/night/index.ts`). The story's nights read as before.
- Tested: typecheck, lint, 193 unit (`night-runs.test.ts`, failing without the fix), 72 e2e (the half-done story test checks the overlay).
- Open (Needs Manish): whether work left half done carries over to the next day's Today.

## 2027-01-01: Autopilot run 64 (setup doesn't add spotted work a second time)
- Bug: setup's "Something missing?" box suggested typing "settlement instruction changes", the work Tend had already spotted; doing so added a second, empty workflow of that name beside the spotted one, on her map and in Workflows. Typing spotted work now says Tend spotted it too and where to set it up, and adds nothing (`spottedWork` in `src/lib/setup.ts`, used by the screen and `saveSetup`). The placeholder suggests something Tend hasn't found. Workflows says "1 step", not "1 steps".
- Tested: typecheck, lint, 194 unit (one new, failing without the fix), 73 e2e (a new story test types the spotted name).
- Open (Ideas in the audit log): showing spotted work as a tile in setup's reveal; Monday's "From setting up your workflows" shown before setup is done.

## 2027-01-01: Autopilot run 65 (Lantern explains a single skill's answer)
- Friction: Lantern opened beside a single skill's answer (a match Tend made on its own, a position file, Priya's question, a draft: most of Today) showed the general "Lantern explains what Tend is doing" panel with Go to Home. It now says what the answer is, which skill gave it and that it waits for her review (or that a draft wasn't sent), with Go to the answer, Ask and the skill's page, and follows Accept, the next step's draft and Not right (`answerHelp` in `src/lib/chat/service.ts`). Scenario 23 in `docs/LANTERN-AUDIT.md`.
- Tested: typecheck, lint, 197 unit (`lantern-answer.test.ts`, failing before the fix), 74 e2e (a new Mike chat test).
- Open (Ideas in the audit log): Lantern on a statement's form before Match the statement still shows the general panel.

## 2027-01-01: Autopilot run 66 (Lantern beside the statement's questions)
- Friction: Lantern opened on a statement's questions, before Match the statement (Monday 07:15, the story's first screen), showed the general "Lantern explains what Tend is doing" panel. It now says Tend read the statement and checked its inputs, that nothing is matched until she confirms the fund (when Tend doesn't know it yet) and the ledger account, and points at any other missing input. It offers Go to the questions (focus on the first question), Connect the fund ledger when it isn't connected, and the workflow's inputs; left open or reopened, it follows Match the statement to the review (`formHelp` in `src/lib/chat/service.ts`). Scenario 24 in `docs/LANTERN-AUDIT.md`.
- Tested: typecheck, lint, 201 unit (`lantern-form.test.ts`, failing before the fix), 75 e2e (a new Mike chat test).

## 2027-01-01: Autopilot run 67 (the chat before the match knows the workflow is running)
- Untrue copy: in a statement's chat before Match the statement, the follow-ups offered "Which workflow fits this?", whose answer said to type @ to start Daily cash breaks (already running), and "Summarise where this stands" said "Nothing has run in this chat yet". Follow-ups now ask about the statement and why Tend asks its questions; mock answers use Lantern's words for the questions, and a run stopped before a review says what it waits for. The live model's line for the questions card says nothing is matched until she presses Match the statement.
- Tested: typecheck, lint, 204 unit (`chat-before-match.test.ts`, failing before the fix), 76 e2e (a new Mike chat test).

## 2027-01-01: Autopilot run 68 (a suggested skill fix doesn't read as learned)
- Untrue copy: a fix the night suggested (v1.4 and v1.5 of Match and explain cash breaks) read as learned before she accepted it, and after Not now: the workflow page's History showed the raw word "proposed", the skill page's What it learned listed it unmarked, Adoption gave it before/after accept rates, and the Skills library said "Learned 2 this week". They now say "Suggested, not live" (Adoption: "Not live yet"), and "Learned this week" counts only versions that went live (`src/lib/version-status.ts`). History on a workflow with no skill yet says so instead of showing nothing.
- Tested: typecheck, lint, 206 unit (`version-status.test.ts`, the count failing before the fix), 76 e2e (the story's Wednesday checks before and after Accept).


## 2027-01-01: Autopilot run 71 (the workflow page's Lantern points at an open suggestion)
- Code health: the workflow page's Lantern choices moved out of the page into `workflowLantern` (`src/lib/wf-lantern.ts`), with a unit test per branch.
- Friction: with nothing stuck and an open suggestion (Position breaks on Monday), Lantern said "Nothing is stuck" with See what it learned and no word of the suggestion Needs attention showed beside it. It now says "1 suggestion waits for your review." and offers Review 1 suggestion; the step-with-no-skill branch does too. Scenario 25 in `docs/LANTERN-AUDIT.md`.
- Tested: typecheck, lint, 218 unit (`wf-lantern.test.ts`, the open-suggestion case failing before the fix), 76 e2e (the story's Position breaks test checks Lantern before and after the suggestion is settled).

## 2027-01-01: Autopilot run 72 (the workflow page's Lantern counts on Adoption)
- Friction: Lantern opened on a workflow page saved no event, so Adoption's Lantern numbers counted only chat Lanterns. Each open by hand (button or ?) now saves a `lantern_open` with topic `workflow` and no run (`src/lib/lantern-log.ts`), and Opened by hand's note says "on a workflow page".
- Tested: typecheck, lint, 219 unit (`lantern-by-hand.test.ts`), 76 e2e (the story's Thursday checks Adoption's note after the workflow page's Lantern is opened).

## 2027-01-01: Autopilot run 73 (a typed ask for the custodian query is always answered)
- Bug: "Draft the custodian query" typed before Accept (or after the draft was shown, or in a chat with no run) got no answer: the chat service took the text away from the model and `emailVendor` did nothing. A typed ask now shows the draft only when it's ready (`draftReady` in `src/lib/chat/service.ts`); otherwise the model answers, and the mock answers from the run's state (not matched yet, the open lines, drafted above, the answer's Next step).
- Tested: typecheck, lint, 222 unit (`draft-ask.test.ts`, failing before the fix), 77 e2e (a new chat test as Mike walks the ask before the match, before Accept and after).

## 2027-01-01: Autopilot run 75 (Lantern follows a re-run in the same chat)
- Bug: after Wednesday's accepted fix re-runs the Halden statement in Tuesday's chat, Lantern still spoke for Tuesday's run: the stuck panel ("The EUR statement hadn't arrived ...", Draft a query, Add a rule) stayed open beside the re-run, the Lantern button kept its dot, opening Lantern by hand reopened that panel, and its Ask answered from Tuesday's findings. The re-run now closes Lanterns about the earlier run, opening by hand skips them (`lanternForOldRun` in `src/lib/chat/service.ts`) and opens one for the re-run ("Tend has matched it. It's waiting for your review.", Go to the review), and the dot shows only for a stuck Lantern about the chat's latest run. Scenario 26 in `docs/LANTERN-AUDIT.md`.
- Tested: typecheck, lint, 228 unit (`lantern-rerun.test.ts`, failing before the fix), 77 e2e (the story's Wednesday checks Lantern beside the re-run).

## 2027-01-01: Autopilot run 76 (setup's opening picture readable on a phone)
- Polish: at 390 px, setup's first picture ("Most of your work has a pattern") drew its work names at about 6 px and week labels at 5 px. From 600 px down a narrow version puts each name above its row of dots (about 12 px and 10 px); wider screens are unchanged. A phone and light theme audit of every main page found nothing else clipped, off the screen or failing axe.
- Tested: typecheck, lint, 228 unit, 77 e2e (the phone setup test checks every label in the picture renders at 9 px or more).

## 2027-01-01: Autopilot run 77 (the chat reads out what a button added)
- Accessibility: cards the chat adds after a button press (the review with its counts, the saved answer, a single skill's answer, the draft, a Lantern that opens by itself on a stuck run) were silent to a screen reader; focus moved to the next button and nothing said what appeared. A status line in the chat now reads one line for each (`announceAdded` in `src/lib/chat/announce.ts`, `useAnnouncer` in `chat-client.tsx`).
- Tested: typecheck, lint, 232 unit (`announce.test.ts`), 77 e2e (the story's Monday and the a11y test's Halden chat check the status line).


## 2027-01-01: Autopilot run 78 (pages wait out a reset instead of failing)
- Bug: a page still loading when someone pressed Reset (another tab, the `/reset` link, a sidebar prefetch) read the tables between the truncate and the reseed and failed ("This page didn't load", `persona` undefined). `getSession()` and `requestDb()` now wait until the seed's last row (`demo_state`) is back, up to 20 seconds (`src/lib/seeded.ts`). Server actions don't wait yet (in the audit log's Ideas).
- Tested: typecheck, lint, 236 unit (`reset-race.test.ts`), 77 e2e (the story's reset-link test starts a reset while Home loads; it failed on the old build).

## 2027-01-01: Autopilot run 82 (Lantern offers input rules only to the workflow's owner)
- Bug: Mike runs Sarah's Daily cash breaks for Fund C. On his stuck Halden run, Lantern offered "Add a rule: wait until 07:30 for every account", and pressing it added the rule to Sarah's workflow, holding everyone's next run; Alex's Lantern then called it "your input rule". Lantern now offers the rule only to the workflow's owner and ignores a press from anyone else (`ruleOwner` in `src/lib/chat/service.ts`); a colleague is told whose rules they are, and a run held by the owner's rule names her.
- Bug, same kind: the wrap-up's "Make it required in Daily cash breaks" made the EUR statement required on Sarah's workflow from Mike's chat. It's offered to the owner only now.
- Tested: typecheck, lint, 250 unit (`lantern-owner.test.ts`; three older tests that pressed the rule or the choice as Mike now run as Sarah), 79 e2e (the a11y test's Mike Lantern has no rule button and names Sarah).

## 2027-01-02: Autopilot run 85 (the corporate action chat answers true before and after the fork)
- Bug: in the Larch notice chat, the suggested "Which workflow fits this?" said to type @ and run Corporate action breaks, which stops at once before the fork and asks for the notice again after it; "Summarise where this stands" said nothing had run. Both now point at the fork, then Match the corporate action with it, then the review. The live model's workflow list and the @ menu now mark a step with no skill "(no skill yet)" (`composerData`), and the @ menu says "Stops at a step with no skill yet" instead of "Runs every step".
- Tested: typecheck, lint, 253 unit (`notice-chat.test.ts`, failing before the fix), 81 e2e (the story's Wednesday follows the suggestion and checks the @ menu).

## 2027-01-02: Autopilot run 86 (waiting for the EUR statement is offered once)
- Bug: Daily cash breaks' page offered "Wait until 07:30 for the EUR statement" on the Improve tab and the 07:30 input rule in Settings and Lantern, and doing either (or the wrap-up's "Make it required") left the others offering it. Whichever she uses first now settles the rest (`src/lib/eur-wait.ts`); the suggestion reads "Already on: your 07:30 input rule waits for the EUR statement." Settings' Add this rule no longer puts the suggestion's reason into the rule's name.
- Tested: typecheck, lint, 258 unit (`eur-wait.test.ts`, failing before the fix), 82 e2e (a story test adds the rule from Settings on Wednesday and checks the rule's name, the Improve tab, the EUR chip and Lantern).

## 2027-01-02: Autopilot run 87 (Lantern answers how Tend decides)
- Bug: "How does Tend decide a match?", "How can I trust the match?" and "How do I know the match is right?" got Lantern's "how to run work" panel (the word "match"), and the model, silenced by Lantern, said nothing. A new how-to topic, How Tend decides (`checks` in `howTo`), answers with the chat's own skill: what each line is checked against, that every status quotes its line, nothing is final until she accepts, and corrections are what Tend learns from.
- Bug: anything naming the ledger got "You asked about connecting a system", including "How do I clear the breaks in the ledger?". Clearing, booking and posting go to the model, whose mock answer says it's done in the ledger system (Tend only reads it) and which lines to keep open. "How do I feature a skill?" is sharing, not improving.
- Tested: typecheck, lint, 269 unit (routing table, `lantern-howto.test.ts`, `reply.test.ts`; eight failing before the fix), 83 e2e (a Mike page test in `m10-chat.spec.ts`).

## 2027-01-02: Autopilot run 95 (what the skills learned this week, asked from Home)
- Friction (Alex): "What did Tend learn this week?" from Home got the general mock reply, and the live model had no tool for it (readSkill needs one skill). A read-only `skillChanges` tool lists every skill's versions made this week in the screens' words (the rule Adoption's What the skills learned uses), and the mock answers from it in chats with no skill: nothing yet, suggested and not live (where to accept it, only for the person it was suggested to), learned, undone.
- Tested: typecheck, lint, 299 unit (`week-learned.test.ts`, failing before the change), 88 e2e (a Mike page test in `m10-chat.spec.ts`).

## 2027-01-02: Autopilot run 98 (the message box grows on a phone; examples fit their boxes)
- Bug (Sarah): the message box stayed one line high, so on a phone a long message showed only its last line and the chat's placeholder was cut. It now grows with what's typed (and its placeholder) up to 160 px, then scrolls.
- Polish (Sarah): Add a rule, the workflow's preference box and Create a workflow's description cut their examples at every width; shorter examples, the rule box takes the row, the description is two lines. The preference example no longer names the v1 invoice world ("budget owner").
- Tested: typecheck, lint, 308 unit, 89 e2e (a phone test in `m6-mobile.spec.ts`, failing on the old build).

## 2027-01-02: Autopilot run 99 (buttons that go away keep keyboard focus)
- Bug (Sarah, Alex): 19 buttons dropped keyboard focus to the top of the page when pressed because they go away (Delete on What Tend knows and workflow preferences, Not mine on spotted work, Describe and Paste on New skill, both Share buttons, the sample procedure, Try it on past examples and its Approve and Fix it). Rows keep a keyboard user's place (`useKeepFocus` in `src/components/keep-focus.ts`); a button that gives way to something new focuses it (the form's first box, the status line, the drafted steps' heading, the first example).
- Adoption's How we measure tab is in the a11y test.
- Tested: typecheck, lint, 311 unit, 90 e2e (a page test in `m9-a11y.spec.ts` and the preference test in `m1-pages.spec.ts`, both failing on the old build).

## 2027-01-02: Autopilot run 101 (On its own can be turned on later and taken back)
- Bug (Sarah, adoption): "Not yet" to Home's "Let Daily cash breaks run on its own?" promised Tend would ask again, but nothing did, lesson 8 had no button and nowhere else could turn On its own on or off; the card's "step back at any time" had no control either. Daily cash breaks' Settings now has an On its own switch: off and unavailable until it's earned (from Wednesday), taken back in one click, read-only for colleagues. Not yet says where it is, lesson 8 opens Settings, the autonomy path links there.
- Tested: typecheck, lint, 313 unit, 90 e2e (the story's Thursday with On its own off presses Not yet and uses the switch; `m1-pages.spec.ts` checks Monday's disabled switch and Mike's read-only state).

## 2027-01-02: Autopilot run 105 (the workflow page says when a step has no skill)
- Friction (Sarah, adoption): a workflow with a step that has no skill (Corporate action breaks before the fork, a workflow set up from a suggestion or in setup) said "Needs attention: Nothing right now." beside Lantern's "A step has no skill yet". Needs attention now names the step, says a run stops there, and offers Fork or Create a skill. The step's tag reads "No skill yet" instead of "Skill", and the Treasury "New" mark shows only on Daily cash breaks.
- Tested: typecheck, lint, 324 unit, 91 e2e (`m1-pages.spec.ts`' Corporate action test and the story's new-workflow check).

## 2027-01-02: Autopilot run 106 (a statement started but not reviewed doesn't count as done with Tend)
- Bug (Sarah, Alex, adoption): trying the statement from setup, or pressing Run workflow, and leaving it on its two questions added 6 minutes with Tend to Home's progress and a tenth to Daily cash breaks' ring, with nothing matched. Runs now count on Home, the map, the workflow page's coverage and the skills' "Used N times" only once someone reviews them (Accept, a change or a flag), as single skills' answers already counted only on Accept.
- Tested: typecheck, lint, 326 unit, 91 e2e (the story's setup test checks 14 min after trying and 20 min after Accept).

## 2027-01-02: Autopilot run 107 (a held run's Lantern and Today say what to do)
- Friction (Sarah, Mike, adoption): "How do I run this?" beside a run held by the 07:30 rule answered with the bare run state ("as your input rule asks", to Mike too) and only Ask and See the workflow. It now answers from the run's stuck panel: whose rule, Draft a query, the rule's settings, and run it again once the statement is in. "How do I stop it waiting?" gets the rules answer.
- Bug (Sarah): Today's note for a held or stopped statement said "Tend needs an answer from you to carry on" with no question to answer; it now says it's held until the EUR statement arrives and to run it again then. Mike's held run on Daily cash breaks' page says Sarah's rule holds it.
- Tested: typecheck, lint, 329 unit, 91 e2e (the story's held-run test asks "How do I run this?").
