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
| Match and explain cash breaks (skill step) | None | Statement lines (numbered), the ledger account record, the counterparty with its settlement instructions, which inputs are missing, the 12 check ids; for an uploaded PDF, the PDF itself too | Structured: findings `{check, name, status, note, line, quote}` |
| Draft a custodian query (skill step) | None | The lines that aren't matched (with the person's edits), the custodian | Structured: `{to, subject, body}` |
| Chat reply (free text) | `src/lib/ai/tools.ts`. Read-only lookups: `lookupLedgerAccount`, `lookupCounterparty`, `lookupSettlement`, `recentRuns` (runs, and single skills' answers in chats: `answerAsWork`), `readSkill` (`readSkillFor`: versions with the screens' status words from `versionLabel` and `learned` from `wentLive`; in mock mode questions about what a skill learned call it, `SKILL_ASK`, `mockSkillText`), `skillChanges` (`skillChangesFor`: every skill's versions labelled with a demo day, the rule Adoption's What the skills learned uses; in mock mode the same question in a chat with no skill or document calls it, `mockChangesText`), `whereStuck` (`teamStuckFor` in `src/lib/team-stuck.ts`: why Lantern opened this week across Operations, the same team totals as Alex's Home panel, never a person; in mock mode a team question in a chat with no document calls it, `STUCK_ASK`, `mockStuckText`). Memory: `remember`, `recall`, `forget` (Mem0). Web, live only: Anthropic `webSearch` (max 3) and `webFetch` (max 3, only links already in the chat). Up to 6 steps | The chat turned into text, plus the document lines (and the PDF, for an upload) | Plain text, plus web sources and memory changes shown under it |
| Read an upload (live only) | None | The first 60 lines of an uploaded PDF | `{kind, vendor (the issuer), po (the account), vendorKind}` from Haiku; heuristics in mock mode |
| Unknown "Only when" (live only) | None | The condition and the run state | `{run, why}` from Haiku, logged as `condition_model` |
| Update the skill: draft the rule | None | The correction and a suggested wording | `{rule}` from Haiku |

Skill steps get their records in the prompt (one call per step, comparable answers for replay), so they have no web access. Chat gets tools because its questions are open-ended ("did the Halden FX trade settle?", "is this bank real?"). The only tools that change anything are `remember` and `forget`, which change the person's own memories; nothing can send, approve or pay. See `docs/TOOLS.md`.

**Uploaded PDFs** (`src/lib/documents/upload.ts`): + > Upload a PDF (up to 4 MB, 20 pages, selectable text). The text is extracted with `unpdf` into numbered lines (`Page n`), so checks quote lines and the quote check still works; the file is kept (`documents.file_data`, base64) and sent to Claude with the text. Uploads belong to the person who uploaded them (`documents.persona_id`) and are offered in their composer only. Mock mode reads the PDF but returns placeholder findings.

## How context is built

### Skill steps (`src/lib/skills/executor.ts`)
`instructionsFor(skillContext(...))` builds the system prompt from four parts, in order:
1. **The skill's live SKILL.md** (`skill_versions.body` at `skills.live_version`). This is the part that improves: a new version is a new row, tested against keepers before it goes live.
2. **This person's preferences for this workflow** (`workflow_prefs`), e.g. "Call a break timing only if it clears within 2 business days".
3. **Twin facts** (`twin_facts`: sections `work`, `everywhere`, and `skill` rows for this skill), e.g. "Never approve a payment on my behalf".
4. **Limits**: read-only; quote exactly or set quote to null.

The user message carries the statement, the ledger account and counterparty records and the missing inputs. After the call, a **quote check** compares every quote with the line it cites; a miss is shown as "not found on that line".

### Chat replies (`src/lib/chat/reply.ts`, prompt in `src/lib/ai/prompts.ts`)
See `docs/HARNESS.md` for the full design. In short:
- **Instructions** (cached): role, tools, limits, how to write, the person's facts, workflows and skills. Each workflow lists its skill steps (`composerData`, which the @ picker shows too); a step with no skill, or naming one not made yet, reads "(no skill yet)", so the model doesn't send anyone to a run that stops there. Nothing in it changes turn to turn.
- **Document** (cached): the chat's numbered lines, and the PDF for uploads.
- **Conversation**: the person's words as user turns, every card as text in assistant turns (`cardText` in `src/lib/chat/reply.ts`: skill updates and their undo, the fork, Treasury handoffs included; workflows and skills by name, never by id; `tests/unit/context.test.ts` fails if a new card kind has no line). The last 14 turns go word for word; older ones are shortened to a line each, and only the latest review goes in full. A cache breakpoint sits before the newest message.
- **This turn** (on the newest message): today's demo day and up to 5 memories found for the question plus the chat's title.
- Replies stream from `POST /api/chat/[id]/reply` (status, tool labels, words, done). `replyToChat` is the same pipeline without streaming (tests, server actions). One reply per message: the waiting flag is claimed with an atomic update. Stop is `POST /api/chat/[id]/stop`; failures, including one while the reply is prepared, are saved as an error that offers Ask again (`retryReply`), and the page streams the retried question without a reload; a stream that ends without `done` shows Ask again or Check again (`useReplyStream`).

## Long-term memory (Mem0) (`src/lib/ai/memory.ts`)
- With `MEM0_API_KEY` set, the twin's long-term memory is Mem0's hosted platform (`mem0ai` SDK, `MemoryClient`). Without it (tests, CI, local) a small in-process store with the same interface stands in.
- **Writes:** each answered chat turn (the person's words + Tend's answer, saved after the reply is shown with `after()`), and each accepted review that had edits or flags ("I changed Rates to red: ...", "I flagged Bank as ..."). Amounts and account numbers are removed first; names stay (the demo's people are made up). Mem0 is told to keep durable facts about how the person works, not one invoice's contents. Memories are filed under `user_id = tend-<persona>`, `agent_id = tend-twin`.
- **Reads:** before a chat reply, the 5 memories most relevant to the question go into the assistant prompt ("Remembered from earlier chats"); before a skill step in a run, up to 4 about that vendor and skill go into the skill's instructions. Replays and the eval never use memories, so a skill change is judged on the skill alone.
- **On purpose:** in chat, "remember that…" calls `remember`, which saves the sentence as written (Mem0 `infer: false`); "forget…" calls `recall`/`forget`, which only deletes that person's memories. A turn that used these tools isn't also sent for extraction, so a forgotten fact doesn't come back. The reply shows "Saved to memory" / "Deleted from memory".
- **Control:** Your twin > What it knows lists the memories with Delete (checked against the person's own memories); Reset clears them. Memory never changes skills or workflows: those still go through Things to improve.
- **Safety:** every Mem0 call has a 6 second limit and a fallback; a failure is logged (`memory_error`) and the reply carries on. Events: `memory_search` (found, ms, the memories used), `memory_add`, `memory_remember`, `memory_forget`. Chat replies log `searches` and web search cost ($10 per 1,000 searches).
- `/api/health` shows `memory: mem0|local`; `/api/memory-check` (password gate) adds, finds, lists and deletes a test memory for a test user and reports each step.

## The runner (`src/lib/runner`)
- A run belongs to a workflow (`runs`); its steps come from `workflow_steps`: `tend` (code), `skill` (executor), `you` (pauses for the person), `gap` (stops: no skill yet).
- `advance()` runs exactly one step and saves its result and the run state to `run_steps` (unique per run and position). Calling it again for a finished step returns the saved result, so retries are safe.
- **Gather the inputs** checks the workflow's inputs. A missing required one stops the run (`needs_input`); Sarah has Coupa off, so the PO is asked for and the form's answer resumes the run. A missing optional one (the Halyard callout log) is noted and the run carries on. Then the workflow's **input rules** are checked (`src/lib/runner/rules.ts`, no model): a "wait until HH:MM" rule stops the run while a statement is missing (`needs.rule` says why); the seeded rules are checked or noted; a rule Tend can't check is recorded as not checked, never guessed. Results go in the `input_rules` event.
- **Only when** conditions: known ones are decided in code (something not Fine, bank details changed, amount over N); anything else would go to a Haiku yes/no (not wired yet: those steps run).
- **Gates**: `you` steps pause for review; skill steps with a gate pause for an OK on their output (the custodian query). Steps done outside Tend (clear the breaks in the ledger) are handed off, not waited on.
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
| Live eval: 6 statements with known answers, match rate, quote failures, latency, cost | Built (`scripts/live-eval.ts`, manual GitHub Action "Live eval") |
| Overnight: scrub signals, sort, draft changes, replay, proposals on Home | Built (`src/lib/night`): Run overnight button; `/api/night` with CRON_SECRET |

## Data model (main tables, `src/db/schema.ts`)
personas, twins (access, toolkit), twin_facts · skills, skill_versions, keepers · workflows, workflow_steps, workflow_prefs · documents, purchase_orders (holds the fund ledger's cash accounts since v2), vendors (counterparties and their settlement instructions) · tasks, started_tasks · runs, run_steps, findings, events · chats, chat_messages · signals, proposals, nights · demo_state (day, auto-run).

## Environments
| | Database | Models | Where |
|---|---|---|---|
| Local and CI | PGlite in process, seeded on first request | Mock | This workspace, GitHub Actions |
| Production | Neon (migrated and seeded at build) | Live (`LLM_MODE=live` + key in Vercel) | https://tend-eta-six.vercel.app |
| PR previews | Neon (the same database, unless preview branches are turned on in the Neon integration) | Live | Vercel preview per PR |

Reset (the sidebar button and `/reset`) truncates every table and reseeds, with no transaction (`neon-http` can't hold one). The seed writes `demo_state` last, so `getSession()` and `requestDb()` wait until that row is back before reading (`src/lib/seeded.ts`, up to 20 seconds): a page loading in another tab during a reset shows the fresh Monday instead of failing. Server actions still read straight away; a chat action during a reset lands on "That page isn't here" (`ctxFor`).

## Next (architecture)
- **Tools for skill steps** once records don't fit in the prompt.
- **Streaming** chat replies (today the reply appears when it's complete).
