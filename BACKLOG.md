# Backlog

Work top to bottom. Each milestone ends with its "done when" passing. See `docs/SPEC.md` section 13.

## M0: Scaffold, CI, database, seed, design tokens
- [x] Next.js 16 app, prototype stylesheet and icons, fonts
- [x] Drizzle schema, first migration, PGlite locally, Neon in production (build-time migrate and seed)
- [x] Seed extracted from the prototype (personas, skills, workflows, documents, tasks, past runs, proposals)
- [x] App shell: sidebar, persona switcher, demo day, Reset
- [x] Demo password gate (`DEMO_PASSWORD`)
- [x] Home reading tasks and Things to improve from the database
- [x] Unit tests (seed) and e2e smoke (gate, Home, persona switch, workflows list)
- [x] GitHub Actions CI
- [x] First green Vercel deploy (Neon connected; https://tend-eta-six.vercel.app)

## M1: Read-only pages from seed
- [x] Home: full task rows (source, workflow, skill, coach), auto-run question, This week with AI (north star, tiles, peers, next skill)
- [x] Workflows list: suggested workflows box, workflow cards with health badge and step chain, Skills library tab, Suggested skills tab
- [x] Workflow detail: health band, How it works flow (read mode), Needs attention, recent runs (expandable), preferences, rules
- [x] Skill page: summary, good at / not for / try saying, what it learned timeline, health, preferences, instructions tab (SKILL.md), examples tab
- [x] Your twin: what it knows, access, activity
- [x] Adoption dashboard for Alex (overview, funnel, quality, people)
- [x] e2e: each page renders its key content for Sarah, Mike and Alex

## M2: Runner and chat with the mock model
- [x] `src/lib/runner`: advance one step per call, gates, needs_input, idempotent run_steps, events (port from `docs/spike/spike.mjs`)
- [x] Skill executor: SKILL.md + workflow prefs + twin facts as instructions; findings schema; quote check
- [x] Model provider switch (`LLM_MODE`), mock fixtures per document
- [x] Chat: empty state, + and @ menus (workflows first, then skills), task opens a chat with the workflow
- [x] Workflow run in chat: inputs check card, two-question form, review table (status menu, flag, quotes open the document panel), progress header
- [x] Accept → wrap-up card (rules: skill gap, missing context, tonight, keeper) → Email the vendor draft
- [x] Canned single-skill chats (statement match, payment lookup, nudge) via mock fixtures
- [x] e2e: Brightline run end to end

## M3: Real model, quote check, update skill with replay
- [x] Free-text replies in chat: Tend assistant prompt (`src/lib/ai/prompts.ts`) + the chat's cards as context; live model on production, mock in tests
- [x] Anthropic provider (`claude-sonnet-5-5`, `claude-haiku-5-5`), token and cost logging per step (cost on the review card; Haiku for unknown conditions in live mode)
- [x] Update the skill: Haiku drafts the rule, replay keepers, apply as new version, undo (chat card and skill page; Change it with Tend on the Instructions tab)
- [x] Save missing context to the twin or workflow inputs
- [x] Live eval script: 6 invoices with expected findings (`scripts/live-eval.ts`, manual GitHub Action; needs the ANTHROPIC_API_KEY repo secret)
- [x] e2e (mock): Halyard run with edit, flag, update skill, missing input
- [x] Read-only tools for chat replies (PO, vendor, payment, recent runs, skill)

## M4: Things to improve, overnight job, demo clock
- [x] `/api/night` (cron, `CRON_SECRET`) and Run overnight button with the overlay
- [x] Night job: scrub, sort into buckets, draft skill changes, replay, write proposals; learned preferences; tips for others
- [x] Accept and reject proposals on Home and the workflow page; v1.5 accept re-runs Halyard and routes to Treasury
- [x] Day advance changes Home; Mike's updates
- [x] e2e: Monday to Wednesday

## M5: Onboarding, create workflow, step form, fork, auto-run
- [x] Onboarding (connect, your work, skills for each step, how it works)
- [x] Workflow editing: flow edit mode, step form (add, edit, move, remove), preferences, workflow proposals
- [x] Create workflow (blank and from a suggested workflow)
- [x] Credit note: wrong skill, fork into Check a credit note
- [x] Auto-run offer and Ready for you items
- [x] Create a skill: fork, describe (Tend drafts the SKILL.md), or paste a SKILL.md
- [x] e2e: full Monday to Thursday story (across the story tests)
- [x] Adoption: Featured on Home and Alex's picks wired to people's Home

## M6: Polish, live eval, video
- [x] Mobile pass, empty and error states, loading states
- [x] Live eval recorded on production; findings quality notes in PROGRESS.md
- [x] Video script and a demo reset link

## M7: Observability and tools (added 27 Dec with Manish)
- [x] Arize AX tracing behind `ARIZE_SPACE_ID` / `ARIZE_API_KEY`; `functionId` per model call; `tracing` on /api/health
- [x] Mem0 long-term memory for the twin
- [x] Chat tools: web search and web fetch (live), remember / recall / forget
- [x] PDF uploads: + > Upload a PDF, checks and replies read it
- [ ] Actions that need approval (Treasury ticket, Outlook draft), after a consent framework (Manish to define)
- [x] Pivot to reconciliation (cash breaks), one skill per piece of work, renames, onboarding pass: decided 27 Dec, now M9 to M15 below
- [x] Live eval moved to the reconciliation saved answers (5 statements, 26 checks); `--dry` lists them without a key. The invoice reference data is no longer needed


# v2 (spec: docs/SPEC-V2.md, also the "V2 spec" tab of the spec doc)

Decided 27 Dec with Manish: Sarah is a reconciliation analyst; dark first; Home is for adoption; Today with actions in place; the adoption engine (Next lesson); Lantern (the Guide); feedback on every run; the work cloud; a workflow is one skill with one checkpoint at the end; the flow spine; Prepare ahead; Next day in the demo bar instead of Run overnight; two personas (Sarah, Alex); the percentile is private. Teams come later.

## M8: Visual system, dark first
- [x] Dark-first tokens with a true light theme (Light theme / Dark theme in the sidebar, kept in the browser)
- [x] Geist Sans and Geist Mono (local package, no font requests); numbers in mono
- [x] The ring component (share Tend did), on the workflow list
- [x] Vercel-like refresh: monochrome with one violet accent, ink primary buttons, squarer corners, faint dot grid behind every page, bracketed mono labels
- [x] Dot field that assembles on load behind the Home header and sign-in page (still when reduced motion is on)
- [x] Ring and mono numbers on the workflow page header and Home (with M10 and M11)

## M9: Reconciliation data, two personas
- [x] New seed for Sarah, reconciliation analyst for Fund A: 8 pieces of work (daily cash breaks, position breaks, desk questions, aged breaks review, broker commissions, month-end cash tie-out, corporate action breaks, spotted settlement instruction changes); statements and breaks as documents; one skill per workflow; saved answers; past runs
- [x] Mock fixtures: match and explain cash breaks, the FX fee wrongly called timing, the SSI change, the missing EUR statement
- [x] Alex's team data for Operations (team totals on his Home)
- [x] Remove Mike from the switcher (his data stays as a teammate's; tests view as him through the persona cookie)
- [x] e2e story rewritten for the reconciliation story (spec section 15)
- [x] Readable addresses for workflows and skills (`/workflows/daily-cash-breaks`); old id addresses redirect. Internal ids stay (no user-visible effect; a rename migration isn't worth the risk)

## M10: IA and Home
- [x] Sidebar: Home, Workflows, Access; Your twin becomes Access (Connections, Permissions, What Tend knows, Activity)
- [x] Next day in the demo bar replaces Run overnight; learning shows in What Tend learned (inside workflows comes with M11)
- [x] Home: header sentence; Today with states (Needs you, Ready, Waiting) and one action per row; Next lesson card (simple picker until M15); What Tend learned; Your progress (minutes with Tend, workflows in use, fixes taught, private percentile)
- [x] Today actions in place: side sheet with what Tend will do, Later today and Not mine (with Undo), J/K and Enter
- [x] Run with progress on the Today row; Chase note with Copy on waiting items (never sent)
- [x] The work cloud (size effort, segments steps, rhythm, fill share, outline skill status, distance similarity). Home order: progress, Today with the rail (lesson, learned, featured), then Your work
- [x] Lanes and Week views for the work cloud; the map moves (drifting bubbles, arriving work, water-level fill, flowing links)
- [x] Alex's Home at team scope

## M11: Workflow page
- [x] Flow spine on the left; right pane tabs Overview, Runs, Improve, Settings, and step details
- [x] Autonomy path in the header; one checkpoint at the end (folding steps into one skill per workflow is still open)
- [x] Editable input rules (stored per workflow, checked before the skill), suggested rules from runs
- [x] Accepted improvements land in the spine, marked New for 7 days; Undo
- [x] Prepare ahead setting; run timeline

## M12: Feedback and Lantern
- [x] Feedback bar on every run Sarah touched (Yes, Partly, No, reasons), stored with the trace, labelled by cause
- [x] Lantern panel: triggers in code, cached Haiku diagnosis (mock in tests), what happened, what to do, why, learn more, Ask about this run
- [x] Closing the loop: the person who flagged is told when the fix ships

## M13: Creating a workflow
- [x] Spotted work to draft; upload an SOP to draft; try on past examples; turn on

## M14: Onboarding story
- [x] Screens 0 to 5 with the reveal animation

## M15: Adoption engine
- [x] Lessons (five kinds, first eight), levels, lessons done as a metric; Prepare ahead as lesson 7
- [x] Alex: lessons by step, where people get stuck, team adoption numbers
