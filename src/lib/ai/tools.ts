// Read-only tools the chat model can call. Each one looks something up in the demo's fixture connectors
// (the fund ledger's cash accounts, counterparties and their settlement instructions, settlements, past runs, skills). None of them can change anything.
import { desc, eq, ilike, or } from 'drizzle-orm';
import { tool } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { PAYMENTS } from '@/lib/skills/fixtures';
import { anthropic } from '@ai-sdk/anthropic';
import { memory, scrubForMemory } from '@/lib/ai/memory';

export function readOnlyTools(db: Db, personaId: string) {
  return {
    lookupLedgerAccount: tool({
      description: 'Look up a cash account in the fund ledger by name, e.g. Fund A USD cash account. Returns the custodian, what the ledger shows and the fund.',
      inputSchema: z.object({ account: z.string() }),
      execute: async ({ account }) => (await db.select().from(t.purchaseOrders).where(ilike(t.purchaseOrders.id, `%${account.trim()}%`)))[0] ?? { error: `No ledger account matching ${account}` },
    }),
    lookupCounterparty: tool({
      description: 'Look up a custodian, broker or other counterparty by name. Returns the last four digits of the account in the settlement instructions on file.',
      inputSchema: z.object({ name: z.string() }),
      execute: async ({ name }) => {
        const rows = await db.select().from(t.vendors).where(ilike(t.vendors.name, `%${name.split(' ')[0]}%`));
        return rows.length ? rows : { error: `No counterparty matching ${name}` };
      },
    }),
    lookupSettlement: tool({
      description: 'Look up whether a trade or wire settled, by reference (e.g. FX-55102) or counterparty name. Returns the settlement date, amount and custodian reference.',
      inputSchema: z.object({ referenceOrCounterparty: z.string() }),
      execute: async ({ referenceOrCounterparty }) => {
        const q = referenceOrCounterparty.toLowerCase();
        const hits = PAYMENTS.filter((p) => p.invoice.toLowerCase() === q || p.vendor.toLowerCase().includes(q.split(' ')[0]));
        return hits.length ? hits : { result: `No settlement found for ${referenceOrCounterparty}` };
      },
    }),
    recentRuns: tool({
      description: 'List this person\u2019s recent workflow runs, newest first, optionally only those whose title mentions a custodian or broker. Returns the title, status and outcome.',
      inputSchema: z.object({ vendor: z.string().optional() }),
      execute: async ({ vendor }) => {
        const rows = await db.select({ title: t.runs.title, status: t.runs.status, outcome: t.runs.outcome, when: t.runs.whenLabel, summary: t.runs.summary })
          .from(t.runs).where(eq(t.runs.personaId, personaId)).orderBy(desc(t.runs.id)).limit(20);
        return (vendor ? rows.filter((r) => r.title.toLowerCase().includes(vendor.toLowerCase().split(' ')[0])) : rows).slice(0, 8);
      },
    }),
    readSkill: tool({
      description: 'Read a skill\u2019s current instructions (SKILL.md) and what changed in each version, by skill name or id.',
      inputSchema: z.object({ skill: z.string() }),
      execute: async ({ skill }) => {
        const [k] = await db.select().from(t.skills).where(or(eq(t.skills.id, skill), ilike(t.skills.name, `%${skill}%`)));
        if (!k) return { error: `No skill matching ${skill}` };
        const versions = await db.select().from(t.skillVersions).where(eq(t.skillVersions.skillId, k.id)).orderBy(desc(t.skillVersions.version));
        const body = versions.find((v) => v.version === k.liveVersion)?.body ?? versions.find((v) => v.body)?.body ?? null;
        return { name: k.name, liveVersion: `v1.${k.liveVersion}`, body, history: versions.map((v) => ({ version: `v1.${v.version}`, change: v.change, status: v.status, check: v.check })) };
      },
    }),
  };
}

export type MemoryChange = { kind: 'saved' | 'forgot'; text: string };

/** Memory on purpose: the person says "remember…" or "forget…". Backed by Mem0 (or the local stand-in); every change
 *  is reported back so the chat can show it, and it shows on Your twin. Amounts and account numbers are removed first. */
export function memoryTools(personaId: string, changes: MemoryChange[]) {
  return {
    remember: tool({
      description: 'Save one lasting fact about how this person works, when they ask you to remember something. Write it as a short third-person sentence, e.g. "Ravi at Northbridge prefers a call before any instruction change". Never include amounts or account numbers.',
      inputSchema: z.object({ fact: z.string().min(3).max(300) }),
      execute: async ({ fact }) => {
        const text = scrubForMemory(fact).trim();
        await memory().addFact(personaId, text);
        changes.push({ kind: 'saved', text });
        return { saved: text };
      },
    }),
    recall: tool({
      description: 'Find what you remember about this person that matches a topic. Returns each memory with its id (use the id with forget).',
      inputSchema: z.object({ topic: z.string() }),
      execute: async ({ topic }) => {
        const found = await memory().search(personaId, topic, 8);
        return found.length ? found.map((m) => ({ id: m.id, text: m.text })) : { result: `Nothing remembered about ${topic}` };
      },
    }),
    forget: tool({
      description: 'Delete memories when the person asks you to forget something. Pass the ids from recall or from "Remembered from earlier chats". Only delete what they asked about.',
      inputSchema: z.object({ ids: z.array(z.string()).min(1).max(10) }),
      execute: async ({ ids }) => {
        const mine = new Map((await memory().list(personaId)).map((m) => [m.id, m.text]));
        const removed: string[] = [];
        for (const id of ids) {
          const text = mine.get(id);
          if (!text) continue; // not this person's memory
          await memory().remove(id);
          removed.push(text);
          changes.push({ kind: 'forgot', text });
        }
        return removed.length ? { forgot: removed } : { result: 'None of those ids are memories of this person' };
      },
    }),
  };
}

/** Anthropic's web search and web fetch, run on Anthropic's side. Live mode only (mock models can't search).
 *  Web fetch only opens URLs that already appear in the conversation. */
export function webTools() {
  return {
    webSearch: anthropic.tools.webSearch_20250305({ maxUses: 3 }),
    webFetch: anthropic.tools.webFetch_20250910({ maxUses: 3, citations: { enabled: true }, maxContentTokens: 8000 }),
  };
}

/** US list price for Anthropic web search: $10 per 1,000 searches. Web fetch has no extra charge. */
export const WEB_SEARCH_COST = 0.01;
