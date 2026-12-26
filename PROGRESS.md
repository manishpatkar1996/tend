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

## Next
- M2 per BACKLOG.md: the runner (`src/lib/runner`, port `docs/spike/spike.mjs`), then the skill executor and the mock model.

## Production
- Production URL: https://tend-eta-six.vercel.app (confirmed 26 Dec: ok, database neon, 3 personas, 6 workflows, 49 tasks). After each merge, open `<production URL>/api/health` and check `database` is `neon` and `ok` is true.

## Needs Manish
- Nothing open.
