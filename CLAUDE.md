# Tend: rules for building this repo

Tend is a demo: workflows that get better every day. A reconciliation analyst (Sarah) clears Fund A's daily cash breaks; skills do the steps; Tend learns from her corrections and proposes fixes that are replayed against saved answers before they go live. All data is made up.

## Autopilot
An hourly scheduled task improves Tend on its own. Its instructions are `docs/AUTOPILOT.md`; its memory is `docs/AUDIT-LOG.md`.

## Read first, every session
1. `docs/SPEC-V2.md`: the v2 product spec (the reconciliation story, IA, Home, workflow page, Lantern, adoption engine). `docs/SPEC.md` is the original build spec (stack, data model, runner, learning loops). `docs/ARCHITECTURE.md` is what is built today; update it when you change how context, tools or the runner work. `docs/MEMORY.md` and `docs/TOOLS.md` cover memory and tools.
2. `BACKLOG.md`: the ordered work list. Take the top unchecked item.
3. `PROGRESS.md`: what the last session did and anything left open.
4. `reference/prototype/`: the v1 clickable prototype (vendor invoices). History only: v2 follows `docs/SPEC-V2.md`, not the prototype.

## Next.js 16 is not the Next.js you know
- Read the guide in `node_modules/next/dist/docs/` before using an API you are unsure of.
- `cacheComponents` is on. Data reads are request-time and must sit inside `<Suspense>`.
- Before any database read in a server component, call `getSession()` or `requestDb()` from `src/lib/session.ts`. Both call `connection()` first, so Next never tries to prerender a DB read. Never call `getDb()` directly in a page.
- Middleware is `src/proxy.ts` (the old `middleware` name is deprecated).
- After a server action that changes what the page shows, call `refresh()` (from `next/cache`) or `revalidatePath`.

## Database
- Drizzle schema in `src/db/schema.ts`. After changing it: `npm run db:generate`, commit the new file in `drizzle/`.
- Local and CI use PGlite (in-process Postgres, set up and seeded on first request). Production uses Neon (`DATABASE_URL`); `scripts/db-setup.ts` migrates and seeds during `npm run build`.
- Seed data lives in `src/db/seed-data.json` (story data) and `src/lib/skills/fixtures.ts` (mock model answers, saved answers). Edit them directly; `docs/SPEC-V2.md` section 15 is the story they follow.
- Reset (sidebar) truncates and reseeds.
- Unit tests get a database from `freshDb()` (`tests/unit/fresh-db.ts`): a copy of the seeded story, built once per test run by `tests/unit/global-setup.ts`. Don't build a PGlite per test (about 2 s each).

## Models
- `LLM_MODE=mock` (tests, CI, local default) uses `MockLanguageModelV4` fixtures. `LLM_MODE=live` uses Anthropic: `claude-sonnet-5-5` for skill steps, `claude-haiku-5-5` for sorting, scrubbing and judging.
- Never call a live model from tests. Never put keys in the repo.

## Before you push
- `npm run typecheck && npm run lint && npm test`
- `npm run build && npm run e2e` (in the Claude build workspace set `PW_CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`, because the preinstalled browser is older than this Playwright).
- The e2e story test (`tests/e2e/story.spec.ts`) is the main signal. Extend it with every user-facing change. It runs after the page tests and resets the demo; page tests must not change shared demo state (use Mike's data if they must).
- e2e specs import `test` and `expect` from `tests/e2e/fixtures.ts`, not `@playwright/test`: it fails a test on any uncaught browser error or 5xx response. A test that expects one calls `allowPageError(/pattern/)`.
- Next keeps the previous page mounted but hidden: in e2e, filter shared controls with `.filter({ visible: true })` and wait for the new page's heading before using them.

## Branches and PRs
- One backlog item (or a small group) per branch: `m<milestone>-<short-name>`. Open a PR to `main` with what changed, how it was tested, and screenshots for UI.
- Vercel builds a preview for every PR. Live-model checks happen there.
- Update `PROGRESS.md` and tick `BACKLOG.md` in the same PR.
- Stop and ask (write it in PROGRESS.md under "Needs Manish") when an item needs a product decision, an account or a secret.

## Writing in the UI
Plain, specific, sentence case. Name things by what the user sees. Buttons say exactly what happens. No exclamation marks.
