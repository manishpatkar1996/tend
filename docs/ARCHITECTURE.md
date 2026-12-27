# Tend architecture (as built, 26 Dec 2026, after M3)

What is running today, file by file. `docs/SPEC.md` is the plan; where the two differ, this file is what the code does.

## One picture

```
Browser (Next.js pages, React)
  Home ─ task button ─┐        Chat page ─ composer (+ / @ / text) ─ cards (review, wrap-up, draft)
                      ▼                          │
               Server actions (src/app/chat-actions.ts)  ── getSession(): persona, demo day, twin access
                      │
        Chat service (src/lib/chat/service.ts) ── stores every card as a chat_messages row
          │                      │
          │ runs work            │ free text
          ▼                      ▼
   Runner (src/lib/runner)    Chat reply (src/lib/chat/reply.ts)
   one step per call,           assistant prompt + the chat as text
   saved to run_steps            │
          │ skill steps          │
          ▼                      ▼
   Skill executor (src/lib/skills/executor.ts) ─┐
                                                ├─ Models (src/lib/ai/models.ts)
                                                │    live: claude-sonnet-5-5 (skills, chat), claude-haiku-5-5 (later: sorting, judging)
                                                │    mock: MockLanguageModelV4 returning fixtures (tests, CI, local)
   Postgres: Neon in production, PGlite locally and in CI (src/db)
```

## Tools the model has

| Call | Tools | What the code puts in the prompt | Output |
|---|---|---|---|
| Check a vendor invoice (skill step) | None | Invoice lines (numbered), the purchase order record, the vendor record, which inputs are missing, the 15 check ids | Structured: findings `{check, name, status, note, line, quote}` |
| Email the vendor (skill step) | None | The findings that aren't Fine (with the person's edits), the vendor | Structured: `{to, subject, body}` |
| Chat reply (free text) | Read-only (`src/lib/ai/tools.ts`): `lookupPurchaseOrder`, `lookupVendor`, `lookupPayment`, `recentRuns`, `readSkill`; up to 5 steps | The chat turned into text, plus the document lines | Plain text |
| Unknown "Only when" (live only) | None | The condition and the run state | `{run, why}` from Haiku, logged as `condition_model` |
| Update the skill: draft the rule | None | The correction and a suggested wording | `{rule}` from Haiku |

Skill steps get their records in the prompt (one call per step, comparable answers for replay). Chat gets tools because its questions are open-ended ("has Kestrel been paid?"). No tool can change anything; nothing can send, approve or pay.

## How context is built

### Skill steps (`src/lib/skills/executor.ts`)
`instructionsFor(skillContext(...))` builds the system prompt from four parts, in order:
1. **The skill's live SKILL.md** (`skill_versions.body` at `skills.live_version`). This is the part that improves: a new version is a new row, tested against keepers before it goes live.
2. **This person's preferences for this workflow** (`workflow_prefs`), e.g. "Pay on the contract's terms, not the invoice's".
3. **Twin facts** (`twin_facts`: sections `work`, `everywhere`, and `skill` rows for this skill), e.g. "Never approve a payment on my behalf".
4. **Limits**: read-only; quote exactly or set quote to null.

The user message carries the document, the PO and vendor records and the missing inputs. After the call, a **quote check** compares every quote with the line it cites; a miss is shown as "not found on that line".

### Chat replies (`src/lib/chat/reply.ts`, prompt in `src/lib/ai/prompts.ts`)
- **System prompt**: who the person is, their twin facts (all sections except per-skill ones), their workflows and skills, today's demo day, what Tend does and never does, how to write.
- **Messages**: every row in the chat in order. The person's words are user turns; every card is turned into text as an assistant turn: inputs check, the two questions, the review with each finding's final status and whether the person changed or flagged it, the wrap-up, the draft, single-skill answers. If the chat has a document, its numbered lines go first.
- One reply per message: the user message carries `awaitingReply`, claimed with an atomic update, so a double click can't answer twice. The page shows "Thinking" and asks for the reply after the message appears.

## The runner (`src/lib/runner`)
- A run belongs to a workflow (`runs`); its steps come from `workflow_steps`: `tend` (code), `skill` (executor), `you` (pauses for the person), `gap` (stops: no skill yet).
- `advance()` runs exactly one step and saves its result and the run state to `run_steps` (unique per run and position). Calling it again for a finished step returns the saved result, so retries are safe.
- **Gather the inputs** checks the workflow's inputs. A missing required one stops the run (`needs_input`); Sarah has Coupa off, so the PO is asked for and the form's answer resumes the run. A missing optional one (the Halyard callout log) is noted and the run carries on.
- **Only when** conditions: known ones are decided in code (something not Fine, bank details changed, amount over N); anything else would go to a Haiku yes/no (not wired yet: those steps run).
- **Gates**: `you` steps pause for review; skill steps with a gate pause for an OK on their output (the vendor email). Steps done outside Tend (approve in Coupa) are handed off, not waited on.
- `resume()` takes the decision: edits and flags become `signals`, Accept saves a **keeper** (the accepted findings) for replay later.

## Tracing and cost
- `events`: every step start, skip, gate, skill result (with quote failures), condition decision, failure, chat reply (with tokens).
- `run_steps.tokens_in / tokens_out / cost` per skill step, priced from `PRICES` in `src/lib/ai/models.ts` (Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50 per million tokens). The review card shows the check's tokens and cost. Chat replies log tokens, cost and tools used.
- **Arize AX tracing** (`src/lib/ai/tracing.ts`, started from `src/instrumentation.ts`): when `ARIZE_SPACE_ID` and `ARIZE_API_KEY` are set, the AI SDK's OpenTelemetry integration sends a span for every model call and tool call to Arize (project `ARIZE_PROJECT_NAME`, default `tend`). Each call carries a `functionId`: `skill-<id>`, `chat-reply`, `draft-rule`, `draft-skill`, `night-sort`, `only-when`. Off in tests and CI. `/api/trace-check` (behind the password gate) sends a test span and reports whether Arize accepted it; `/api/health` shows the last export's result.
- `/api/health` (public): database (neon or pglite), model mode (live or mock), whether a key is set (never the key), tracing (arize or off), seeded counts, deployed commit.

## Learning loops: built and not yet built
| Loop | Status |
|---|---|
| Wrap-up on Accept (edit → skill gap, couldn't check → missing context, flag → tonight, nothing → keeper) | Built (rules, no model) |
| "Always ask for timesheets first" saves a twin fact | Built |
| Update the skill: Haiku drafts the rule, replay keepers (pinned all, others 95%), apply or hold, undo | Built (`src/lib/skills/update.ts`) |
| Missing context to the workflow: make the callout log a required input | Built |
| Live eval: 6 invoices with known answers, match rate, quote failures, latency, cost | Built (`scripts/live-eval.ts`, manual GitHub Action "Live eval") |
| Overnight: scrub signals, sort, draft changes, replay, proposals on Home | Built (`src/lib/night`): Run overnight button; `/api/night` with CRON_SECRET |

## Data model (main tables, `src/db/schema.ts`)
personas, twins (access, toolkit), twin_facts · skills, skill_versions, keepers · workflows, workflow_steps, workflow_prefs · documents, purchase_orders, vendors · tasks, started_tasks · runs, run_steps, findings, events · chats, chat_messages · signals, proposals, nights · demo_state (day, auto-run).

## Environments
| | Database | Models | Where |
|---|---|---|---|
| Local and CI | PGlite in process, seeded on first request | Mock | This workspace, GitHub Actions |
| Production | Neon (migrated and seeded at build) | Live (`LLM_MODE=live` + key in Vercel) | https://tend-eta-six.vercel.app |
| PR previews | Neon (the same database, unless preview branches are turned on in the Neon integration) | Live | Vercel preview per PR |

## Next (architecture)
- **Tools for skill steps** once records don't fit in the prompt.
- **Streaming** chat replies (today the reply appears when it's complete).
