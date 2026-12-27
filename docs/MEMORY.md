# Memory in Tend (as built, 27 Dec 2026)

Also in the spec doc's "Memory and harness" tab. Code: `src/lib/ai/memory.ts` (Mem0), `src/db/schema.ts` (the rest).

## Six kinds of memory

The split that matters: **personal** memory (1 to 3) shapes what Tend says to one person, who sees it and can delete it. **Shared** memory (4 to 6) changes how the work is done, so it changes only after a re-test on saved answers and a person's Accept.

| Kind | Written when | Read when | Who controls it | Where |
|---|---|---|---|---|
| 1. The chat | Every message and card (inputs check, review, wrap-up, draft) | A chat reply: each card becomes text the model reads | The person | `chat_messages` |
| 2. Twin facts | On purpose: the questions form ("billed to"), wrap-up choices ("ask for timesheets first"), seeded profile | Every skill step and chat reply | The person: confirm, delete, clear Right now | `twin_facts` |
| 3. Long-term memory | After each chat answer, and when a review is accepted with edits or flags. Mem0 extracts short facts | Before a chat reply (top 5) and a skill step in a run (top 4, by vendor and skill). Never in re-tests or the eval | The person: Your twin > Remembered from your chats > Delete. Reset clears all | Mem0, user `tend-<person>`, agent `tend-twin` |
| 4. Workflow preferences | A suggestion is accepted ("emails under 120 words") | That workflow's skill steps | The person, per workflow | `workflow_prefs` |
| 5. Skill memory | A new SKILL.md version: Update the skill, Change it with Tend, an accepted overnight fix | Every run of the skill | Applied only if all pinned keepers and 95% of the rest still match; Undo | `skill_versions`, `keepers` |
| 6. Signals | Edits, flags, accepts, pins, rejected suggestions | The overnight run, after names and numbers are removed | Nobody edits them; they only become suggestions | `signals`, `nights` |

Overnight, signals (6) become suggestions; accepted ones land in preferences (4) or a new skill version (5).

## Mem0 in four calls

| Call | When | Notes |
|---|---|---|
| `add(messages, { userId, agentId, metadata, customInstructions })` | After a chat answer is shown (`after()`), and when a review with edits or flags is accepted | Amounts and account numbers removed first. Mem0 is asked to keep lasting facts about how the person works, not one invoice. Extraction happens in the background, so a memory can take a few seconds to be findable. |
| `search(query, { filters: { user_id }, topK })` | Before a chat reply (question as query) and a skill step in a run (vendor + skill name) | Results go into the prompt under "Remembered from earlier chats", separate from twin facts. |
| `getAll({ filters: { user_id } })` | Your twin > What it knows | Listed with Delete. |
| `add([fact], { infer: false })` | The person says "remember that…" (the `remember` tool) | Saved as written, no extraction. The turn isn't also sent to `add`. |
| `delete(id)`, `deleteAll({ userId })` | Delete on Your twin, the `forget` tool, and Reset (all three personas) | Only the person's own memory ids are deleted. |

Every call has a 6 second limit and falls back to "nothing remembered"; failures are logged as `memory_error`. Events `memory_search` (found, ms, the memories used) and `memory_add` show what happened. Without `MEM0_API_KEY`, a local in-process store with the same interface stands in (tests, CI, local).

Check production: `/api/health` shows `memory: mem0`; `/api/memory-check` (signed in) adds, finds, lists and deletes a test memory.

## Rules
- Never stored in any memory: invoice amounts, account numbers, document text, anything that could be inside information.
- Re-tests and the eval never use personal memory: a skill change is judged on the skill alone.
- Memory never changes skills or workflows by itself.
