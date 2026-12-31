# The chat harness: context, tools and memory

How Tend builds what Claude sees on each chat turn, and why. Code: `src/lib/chat/reply.ts`, `src/lib/ai/prompts.ts`, `src/lib/ai/tools.ts`, `src/lib/ai/memory.ts`, `src/lib/skills/executor.ts`.

## What we took from the best public write-ups

| Lesson | Source | What Tend does |
|---|---|---|
| Context is a finite attention budget; more tokens lower recall ("context rot") | Anthropic, *Effective context engineering for AI agents* (2025) | Long chats keep the last 14 turns word for word and shorten older ones to a line each; earlier reviews become counts, only the latest review goes in full |
| Keep the prompt prefix stable and append-only; a timestamp at the top kills the cache | Manus, *Context engineering for AI agents* (2025) | The demo day and the memories found for this turn moved out of the system prompt to the newest message |
| Mark cache breakpoints explicitly | Manus; AI SDK Anthropic provider docs | Three breakpoints: stable instructions (with the tool list before them), the chat's document, and the conversation up to the newest message |
| Few tools, clearly bounded, token-efficient results, errors that say what to try | Anthropic, *Writing effective tools for agents* (2025); *Seeing like an agent* (Claude Code) | Same 5 read-only tools plus memory; misses return the known names to try; results capped at 6 rows and long fields cut; no tool is added or removed between turns |
| Clear stale tool results rather than letting them pile up | Anthropic, context editing (`clear_tool_uses`) | Tool calls are not stored in the chat history at all: the saved answer is the record, and the "Checked the fund ledger" line shows what was looked up |
| Memory types: semantic (facts), episodic (experiences), procedural (instructions) | LangChain memory docs, after the CoALA paper | Facts: twin facts and Mem0 memories. Episodes: runs, reviews and saved answers. Procedure: the skill's SKILL.md, changed only through tested versions |
| Retrieve just in time; don't load everything | Anthropic, context engineering and the memory tool | Memory search runs per turn with the question plus the chat's title, dedupes against saved facts, keeps the top 5 |

## The order of a chat turn

```
instructions (system)  role, tools, never, writing, the person's facts, workflows, skills   ← cache breakpoint 1
user                   the document in this chat (numbered lines; the PDF too for uploads)    ← cache breakpoint 2
assistant              "Noted."
...                    the conversation (older turns shortened, cards as text)               ← cache breakpoint 3 (message before the newest)
user                   the newest message + <turn_context> (today, memories with ids)
```

- Anthropic reads the cache by prefix (tools, then system, then messages). Everything above the newest message is identical to the last turn, so most of each request is read from cache at a tenth of the input price, and the first token arrives sooner. `chat_reply` events log `cacheRead` and `cacheWrite` tokens to check this on production.
- Skill steps cache their instructions too (`executor.ts`): every statement and every replay against saved answers sends the same SKILL.md, preferences and facts.

## Streaming

`POST /api/chat/[id]/reply` streams newline-delimited JSON: `status` while Tend reads the chat and memories, `tool` with a plain label while a lookup runs ("Checking the fund ledger"), `text` as words arrive, `done` with the saved message. The page shows each step, then the words with a caret, then the saved answer with Copy and follow-up questions.

- One reply per message: the waiting flag is claimed with an atomic update, so a second request answers nothing.
- Leaving the page doesn't stop the answer; it's saved and shows when you come back. **Stop** writes a `chat_stop` event that the stream checks every 400 ms, so it works whichever server holds the stream. A stopped answer keeps what was written and isn't sent to memory.
- A failed reply says so plainly and offers **Ask again**, which removes the error and puts the question back; the page streams the answer again without a reload. A failure after the question is claimed but before the model is called (reading the chat, memory, the document) is saved as the same error, so a question is never left with nothing under it.
- A stream that ends without `done` (a dropped connection, a server that stopped) says so instead of spinning: **Ask again** when the question is still waiting (Tend never got it), **Check again** when Tend had claimed it and may still be writing. In mock mode, the request header `x-mock-reply: fail` makes an answer fail like an overloaded model, for e2e.

## Tools

Rules for every tool: one job, a name and description written for the model (when to call it, what it returns), a short result, and a miss that says what exists. Read-only except `remember` and `forget`, which only change the person's own memories. The tool list never changes between turns (web tools are on or off for the whole deployment), so the cached prefix holds.

## Memory

| Kind | Where | Written | Read |
|---|---|---|---|
| Facts the person stated | `twin_facts` | Onboarding, Access | Every chat turn (stable part) and skill step |
| Things picked up from chats | Mem0 (`memory.ts`) | After each answered turn, in the background; on purpose with "remember…" | Per turn: top 5 for the question + chat title, deduped |
| What happened | runs, reviews, keepers | By the runner (single skills' answers: the chat's `canned` cards) | `recentRuns` tool; replays |
| How to do the work | skill versions | Only through tested, approved versions | Skill steps |

Memory never changes how a skill works. That goes through Things to improve, replayed against saved answers first.

## Next, when there's real traffic

- Summarise shortened turns with Haiku instead of clipping them, once chats run past 30 turns.
- Turn on Anthropic's server-side context editing if tool-heavy chats appear.
- A tool eval: real questions from the logs, scored on whether the right tool was called and the answer cited it.

## Sources

- Anthropic, Effective context engineering for AI agents: https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- Anthropic, Writing effective tools for agents, with agents: https://www.anthropic.com/engineering/writing-tools-for-agents
- Claude, Seeing like an agent: how we design tools in Claude Code: https://www.claude.com/blog/seeing-like-an-agent
- Manus, Context engineering for AI agents: lessons from building Manus: https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus
- Anthropic, Context editing: https://platform.claude.com/docs/en/build-with-claude/context-editing
- AI SDK, Anthropic provider (cache control): https://ai-sdk.dev/providers/ai-sdk-providers/anthropic
- LangChain, Memory overview: https://docs.langchain.com/oss/python/concepts/memory
