# Tend

Workflows that get better every night. An AI work layer for operations teams: workflows with steps, skills and gates, a personal twin, and overnight learning that proposes skill fixes, replayed against accepted answers before they go live.

Demo data only. Built with Next.js 16, the Vercel AI SDK and Postgres.

## Run it
```bash
npm install
npm run dev            # uses PGlite (in-process Postgres), seeded on first request
npm test               # unit tests
npm run build && npm run e2e
```
Set `DEMO_PASSWORD` to turn on the password gate. `LLM_MODE=mock` (default) uses fixture models; `LLM_MODE=live` needs `ANTHROPIC_API_KEY`.

## Docs
- `docs/SPEC.md`: build spec
- `BACKLOG.md`, `PROGRESS.md`: what's next, what's done
- `reference/prototype/`: the clickable prototype this app follows
- `docs/spike/spike.mjs`: the technical spike (runner, gates, replay, overnight sorting), offline
