# Progress

## 2026-12-26: M0 (first push)
- Next.js 16 app with the prototype's stylesheet and icons; shell with sidebar, persona switcher, demo day and Reset.
- Drizzle schema (about 25 tables) and first migration. PGlite locally and in CI; Neon in production via `scripts/db-setup.ts` at build time.
- Seed extracted from the prototype into `src/db/seed-data.json` (3 personas, 15 skills, 6 workflows, 3 documents, 49 tasks, past runs, proposals).
- Demo password gate (`src/proxy.ts`, `DEMO_PASSWORD`).
- Home reads tasks (with source, workflow, skill) and Things to improve from the database. Other pages are placeholders.
- Tests: 4 unit (seed, steps, reset), 3 e2e (gate, Home, persona switch, workflows list). All passing locally.
- CI: typecheck, lint, unit, build, e2e on every push and PR.

## Next
- M1 per BACKLOG.md.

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

## Production
- Production URL: https://tend-eta-six.vercel.app (confirmed 26 Dec: ok, database neon, 3 personas, 6 workflows, 49 tasks). After each merge, open `<production URL>/api/health` and check `database` is `neon` and `ok` is true.

## Needs Manish
- Nothing open.
