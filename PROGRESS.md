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

## Needs Manish
- Connect Neon in the Vercel project (Storage → Neon) so production has `DATABASE_URL`.
