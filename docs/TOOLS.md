# Tools: today and next (27 Dec 2026)

## Today
- **Chat replies** (`src/lib/ai/tools.ts`), up to 6 steps:
  - Read-only lookups: `lookupLedgerAccount`, `lookupCounterparty`, `lookupSettlement`, `recentRuns` (workflow runs and, from run 61, the answers a single skill gave in a chat this week, with the skill and whether she accepted or rejected them), `readSkill` (from run 91, each version's status in the screens' words, "Suggested, not live" for a fix not accepted yet, with `learned` true only for versions that went live). `skillChanges` (from run 95, every skill's versions made this week across the team, in the same words, for "What did Tend learn this week?" asked where no skill is in the chat). `whereStuck` (from run 103, why Lantern opened this week across Operations as team totals, the numbers on Alex's Home, for "Where do people get stuck?").
  - Web (live mode only): Anthropic `webSearch_20250305` (max 3 per reply) and `webFetch_20250910` (max 3, citations on, 8K tokens, only URLs already in the chat). Sources show under the answer. The prompt forbids amounts, account numbers, invoice text or the person's name in a query.
  - Memory: `remember` (saves one sentence as written), `recall` (finds memories with ids), `forget` (deletes by id, only the person's own). Changes show under the answer and on Your twin.
- **PDF uploads**: + > Upload a PDF. The text becomes numbered lines; the PDF goes to Claude alongside them for checks and chat replies.
- **Skill steps:** no tools. Records go in the prompt, one call per step, so answers stay comparable for re-tests.
- Nothing can send, approve or pay.

## Candidates
`@ai-sdk/anthropic` 4.0.128 includes Anthropic's built-in tools: `webSearch_20260318`, `webFetch_20260318`, `codeExecution_20260120`, `memory_20250818` (plus bash, text editor, computer).

| Tool | Adds | How | Guard | Effort |
|---|---|---|---|---|
| Read real PDFs | Check any attached invoice | PDF as a file part; quote check on extracted lines | Demo files only; amounts never to memory | Medium |
| Web search | Vendor checks, bank-change fraud news, with sources | Anthropic `webSearch` in chat + a "Check a new vendor" skill | Allowed domains; no invoice data in queries; cite | Small |
| Web fetch | Read a page the person pastes | Anthropic `webFetch` in chat | Only URLs the person gave | Small |
| Code execution | Exact totals, tax, statement matching | Anthropic `codeExecution` for statement and totals skills | Sandbox; demo data | Small to medium |
| Memory tools | "Remember that..." / "Forget that" on purpose | `remember` / `forget` tools on Mem0 | Same scrubbing; shows on Your twin | Small |
| Contract search | Answers from the SOW clause | pgvector on Neon + `searchContracts` | Needs an embeddings key | Medium |
| Connectors (read) | Real inbox, Coupa, ServiceNow | MCP or APIs as read-only tools | Read-only accounts | Large |
| Actions with approval | Treasury ticket, Outlook draft | Write tools behind AI SDK tool approval | Never send, approve or pay; shown first | Medium |
| Ask the person | One question mid-task | Tool that pauses with a question card | One per step | Small |

Status (27 Dec): web search and fetch, memory tools and PDF uploads are built. Actions with approval wait for a consent framework. Code execution and contract search aren't planned for now.
