# Tend build spec v2 (workflows first)

Source of truth for the build loop. For what is built today (tools, context, runner), see `docs/ARCHITECTURE.md`. Mirrors the "Build spec" tab of the spec doc (https://claude.ai/artifact/7tM5i3sF1wSXtEgNPQn3q3). Prototype: `reference/prototype/` (live copy: https://claude.ai/artifact/F513zERyURyFxq4FQXAmUE).

## 1. What done looks like
- The Monday to Thursday story from the prototype runs in the deployed app with a real model: Brightline invoice, Halyard invoice (edit, flag, update skill, missing input), overnight run, accept fixes on Home, credit note fork, auto-run on Thursday.
- Every run is traced step by step, and every skill change is replayed against saved answers before it goes live.
- The same story runs offline in CI with a mock model.
- A 2-minute video can be recorded from the deployed app.

## 2. Stack
| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, `cacheComponents`), TypeScript, React 19 |
| UI | Prototype stylesheet (`src/app/tend.css`) plus Tailwind 4 for new bits. Fonts: Newsreader, Instrument Sans. Accent moss #2f5d46 |
| AI | Vercel AI SDK 7 (`ai`, `@ai-sdk/anthropic`). `ToolLoopAgent` for skill steps; `generateText` with `Output.object` for sorting and judging |
| Models | `claude-sonnet-5-5` for skill steps; `claude-haiku-5-5` for sorting, scrubbing, judging |
| Runner | Our own, state in Postgres, one step per request |
| Database | Neon (production, via Vercel Marketplace); PGlite (local, CI) |
| ORM | Drizzle |
| Nightly | Vercel Cron → `/api/night` (with `CRON_SECRET`), plus a Run overnight button |
| Tracing | `events` table from AI SDK step hooks; Langfuse later |
| Auth | Persona switcher (Sarah, Mike, Alex) and one demo password |
| Tests | Vitest (unit, integration on PGlite), Playwright (full story, mock model) |
| Hosting | Vercel from GitHub; previews per PR |

Not used: Pi harness, Claude Agent SDK, Managed Agents, LangGraph.

## 3. Spike (26 Dec, `docs/spike/spike.mjs`)
Proven offline with `MockLanguageModelV4`: inputs check (optional input missing, carried on) → skill step as `ToolLoopAgent` with a `lookupPO` tool and `Output.object` findings → quote check → pause at review → resume with an edit and a flag → email step (only when something is not fine) → pause for OK → hand-off → done. State saved after every step. `onStepFinish` events. Replay: new version 1/1, old version 0/1. Overnight sorting into typed buckets.
Not proven yet: real-model finding quality, latency, cost per run, streaming in chat.

## 4. Architecture
- Pages: Onboarding, Home, Chat, Workflows, Workflow detail, Create workflow, Skill, Skills library, Your twin, Adoption.
- API: tasks, runs (start, advance, resume), chat, skills (propose, replay, apply, undo), proposals (accept, reject), workflows (CRUD, steps), twin, night, demo (reset, day).
- Runner: advances a run one step at a time; stops at gates, missing inputs or the end.
- Skill executor: instructions = SKILL.md + workflow preferences + relevant twin facts; AI SDK call; quote check; findings and events.
- Connectors (fixtures): AP inbox, Coupa (POs, receipts), vendor list, ERP payments, Teams, ServiceNow. One interface each, backed by seeded tables.
- Overnight job: reads signals, scrubs, sorts, drafts changes, replays, writes proposals. Never applies a change by itself.

## 5. Data model
See `src/db/schema.ts`. Key tables: personas, twins (access), twin_facts, skills, skill_versions, keepers, workflows (sources, inputs, rules, output, auto_run), workflow_steps (kind tend/skill/you/gap, skill, description, when_text, produces, gate), workflow_prefs, documents (lines, checks, couldnt), tasks (per persona and day, with cond), started_tasks, runs, run_steps, findings, chats, chat_messages, signals, proposals, nights, events, demo_state, purchase_orders, vendors.

## 6. Runner
- Step kinds: `tend` (code), `skill` (AI SDK), `you` (always pauses), `gap` (blocks and asks for a skill).
- Gather inputs first. Required missing → `needs_input`. Optional missing → carry on, mark related checks `couldnt`.
- Only when: known conditions in code (something not fine, bank details changed, amount over N); anything else asked of Haiku as yes or no against the run state, logged.
- Gates: `you` steps and steps with `gate` save the run as `waiting`. Resume takes the decision (accept, edits, flags, approved draft).
- One model step per request; the client calls advance until the run stops.
- `run_steps` unique on (run_id, position); repeating an advance returns the saved output.
- Auto-run: new tasks start a run on arrival and stop at the first `you` gate (Ready for you).

## 7. Skills
- SKILL.md with front matter, versioned. Output schemas: findings (check, status, note, line, quote), draft (to, subject, body), answer (text, sources), summary (sections).
- Quote check after every findings step; failed quotes shown as unverified.
- Limits: 8 agent steps, token cap per run, read-only tools.

## 8. Learning loops
- Wrap-up on Accept (rules, no model): edited finding → skill gap card (Update the skill / Just this once); couldn't check → missing context card; flag without edit → for tonight; nothing changed → keeper.
- Update the skill: Haiku writes one rule into SKILL.md Rules → replay every keeper with the candidate → apply only if all pinned and ≥95% of the rest match → undo available.
- Overnight: signals → scrub (regex for amounts and accounts, Haiku for names) → buckets → drafted skill changes replayed → proposals. Also: missing input in 1 of last 7 runs → input change; escalation flag → add-step; 3 similar draft edits → preference; inbox items with no workflow → suggested workflow.

## 9. Pages (from the prototype)
Onboarding; Home (tasks with source, workflow, skill; auto-run question; Things to improve; This week with AI); Chat (empty state, + and @, workflow run, review, wrap-up, draft, progress header); Workflows (suggested box, cards with health and chain, skills library, suggested skills); Workflow detail (health band, How it works flow with edit mode and step form, Needs attention, runs, preferences, rules); Create workflow; Skill page; Your twin (knows, access, activity); Adoption; Overnight overlay.

## 10. Seed and demo clock
Seed from `src/db/seed-data.json`. `demo_state.day` (0–3) drives Home. Run overnight runs the real night job then advances the day. Reset reloads the seed.

## 11. Testing
Unit (runner, gates, conditions, quote check, wrap-up rules, replay rule, scrubbing); integration on PGlite with mock fixtures; e2e Playwright story (main signal); live eval on a preview (5 invoices, pass rate, latency, cost); CI on every PR.

## 12. Safety
Made-up data. Twin is read-only, never sends, approves or pays. Signals scrubbed before cross-person use. Secrets only in Vercel and GitHub settings.

## 13. Milestones
M0 scaffold · M1 read-only pages · M2 runner and chat (mock) · M3 real model, update skill, replay · M4 overnight and proposals · M5 onboarding, editing, fork, auto-run · M6 polish, live eval, video. Details and checkboxes in `BACKLOG.md`.

## 14. Environment
`ANTHROPIC_API_KEY`, `DATABASE_URL`, `CRON_SECRET`, `LLM_MODE` (mock|live), `DEMO_PASSWORD`. Later `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`.

## 15. Risks
Real findings noisier than fixtures (live eval in M3). Model-evaluated conditions can be wrong (logged; known ones in code). Vercel Hobby is non-commercial with daily cron (fine for a demo).
