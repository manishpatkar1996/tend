# Tend architecture (as built, 26 Dec 2026)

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

## Tools the model has today

**None.** No step gives the model a tool to call. Everything it needs is put into the prompt up front:

| Call | What the code fetches and puts in the prompt | Output |
|---|---|---|
| Check a vendor invoice (skill step) | Invoice lines (numbered), the purchase order record, the vendor record, which inputs are missing | Structured: 15 findings `{check, name, status, note, line, quote}` |
| Email the vendor (skill step) | The findings that aren't Fine (with the person's edits), the vendor | Structured: `{to, subject, body}` |
| Chat reply (free text) | The chat turned into text, plus the document lines | Plain text |

The model never sends, approves or pays: there is no tool that could, and the prompts say so.

The spike (`docs/spike/spike.mjs`) showed the tool route works (`ToolLoopAgent` with a `lookupPO` tool). We chose to pass records in the prompt for now because the demo has a handful of fixed records and it keeps each step to one model call. Read-only tools (look up a PO, a vendor, a payment, past runs) are the natural next step when the data gets bigger; see "Next" below.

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
- `run_steps.tokens_in / tokens_out` per skill step. Cost per step (from the token counts) arrives with M3.
- `/api/health` (public): database (neon or pglite), model mode (live or mock), whether a key is set (never the key), seeded counts, deployed commit.

## Learning loops: built and not yet built
| Loop | Status |
|---|---|
| Wrap-up on Accept (edit → skill gap, couldn't check → missing context, flag → tonight, nothing → keeper) | Built (rules, no model) |
| "Always ask for timesheets first" saves a twin fact | Built |
| Update the skill: Haiku drafts the rule, replay keepers, apply or hold, undo | M3 |
| Overnight: scrub signals, sort, draft changes, replay, proposals on Home | M4 |

## Data model (main tables, `src/db/schema.ts`)
personas, twins (access, toolkit), twin_facts · skills, skill_versions, keepers · workflows, workflow_steps, workflow_prefs · documents, purchase_orders, vendors · tasks, started_tasks · runs, run_steps, findings, events · chats, chat_messages · signals, proposals, nights · demo_state (day, auto-run).

## Environments
| | Database | Models | Where |
|---|---|---|---|
| Local and CI | PGlite in process, seeded on first request | Mock | This workspace, GitHub Actions |
| Production | Neon (migrated and seeded at build) | Live (`LLM_MODE=live` + key in Vercel) | https://tend-eta-six.vercel.app |
| PR previews | Neon (the same database, unless preview branches are turned on in the Neon integration) | Live | Vercel preview per PR |

## Next (architecture)
- **Read-only tools for skill steps and chat** (`ToolLoopAgent`): look up a PO, a vendor record, a payment, past runs and keepers. Needed once records don't fit in the prompt; also lets chat answer "has Kestrel been paid?" from data instead of a fixture.
- **Cost per step** and a per-run total on the workflow page.
- **Haiku** for unknown "Only when" conditions, drafting skill rules, and sorting overnight signals.
- **Streaming** chat replies (today the reply appears when it's complete).
