// Read-only tools the chat model can call. Each one looks something up in the demo's fixture connectors
// (the fund ledger's cash accounts, counterparties and their settlement instructions, settlements, past runs, skills). None of them can change anything.
import { and, desc, eq, gte, ilike, or } from 'drizzle-orm';
import { tool } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { CANNED, DRAFT_SKILLS, PAYMENTS } from '@/lib/skills/fixtures';
import { anthropic } from '@ai-sdk/anthropic';
import { memory, scrubForMemory } from '@/lib/ai/memory';
import { summariseRun } from '@/lib/run-summary';
import { DAYS } from '@/lib/session';
import { versionLabel, wentLive } from '@/lib/version-status';
import { teamStuckFor } from '@/lib/team-stuck';

/** What the chat shows while a tool runs. Plain words for what Tend is doing, never the tool's name. */
export const TOOL_LABEL: Record<string, string> = {
  lookupLedgerAccount: 'Checking the fund ledger', lookupCounterparty: 'Looking up the counterparty', lookupSettlement: 'Checking settlements',
  recentRuns: 'Reading your recent runs', readSkill: 'Reading the skill', skillChanges: 'Reading this week\u2019s skill changes', whereStuck: 'Reading where people get stuck', remember: 'Saving to memory', recall: 'Searching memory',
  forget: 'Deleting from memory', webSearch: 'Searching the web', webFetch: 'Reading the page',
};

/** The same, once done, shown above the answer. Memory changes have their own note, so they aren't listed. */
export const TOOL_DONE: Record<string, string> = {
  lookupLedgerAccount: 'Checked the fund ledger', lookupCounterparty: 'Looked up the counterparty', lookupSettlement: 'Checked settlements',
  recentRuns: 'Read your recent runs', readSkill: 'Read the skill', skillChanges: 'Read this week\u2019s skill changes', whereStuck: 'Read where people get stuck', webSearch: 'Searched the web', webFetch: 'Read the page',
};

const words = (q: string) => (q.toLowerCase().match(/[a-z0-9-]{3,}/g) ?? []).filter((w) => !['the', 'and', 'fund', 'account', 'cash'].includes(w));
/** Results are kept short: the model reads every token of them on every later step. */
const MAX_ROWS = 6;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
/** How recent a run is: work done in the demo first (by when it was made), then the seeded history by its label
 * ("Last Fri 07:22", "Last week", "Last month"). Seeded rows were inserted per workflow, so their ids say nothing about time. */
function recency(r: { day: number | null; when: string | null; at: Date }) {
  if (r.day != null && r.day >= 0) return r.at.getTime();
  const w = /^Last (Mon|Tue|Wed|Thu|Fri)/.exec(r.when ?? '');
  if (w) return 1000 + WEEKDAYS.indexOf(w[1]) * 10;
  if (/last week/i.test(r.when ?? '')) return 900;
  if (/last month/i.test(r.when ?? '')) return 500;
  return 0;
}

export type RecentWork = { title: string; status: string; outcome: string | null; when: string | null; result: string | null; skill?: string };

/** A card's body on one line: list items run on, separated by semicolons where they have no full stop. */
function oneLine(body: string) {
  const parts = body.split('\n').map((l) => l.replace(/^\s*\u2022\s*/, '').trim()).filter(Boolean);
  return parts.map((x, i) => (i < parts.length - 1 && !/[.:!?]$/.test(x) ? `${x};` : x)).join(' ');
}

/** Up to `max` characters, cut at the last full sentence that fits (else at a word, with an ellipsis). An answer gets room
 *  for its whole body (the longest sample is under 300), so a list like "Two don't: ..." keeps both items. */
function short(text: string, max = 320) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = cut.lastIndexOf('. ');
  return end > 60 ? cut.slice(0, end + 1) : `${cut.slice(0, max - 1).replace(/\s+\S*$/, '')}\u2026`;
}

/** A single skill's answer in a chat (a match Tend made on its own, a position file, Priya's question, a draft), as recent work. */
export function answerAsWork(p: { key?: string; ok?: boolean; wrong?: boolean }, day: number | null, skillNames: Record<string, string>): RecentWork | null {
  const c = p.key ? CANNED[p.key] : undefined;
  if (!c) return null;
  const draft = DRAFT_SKILLS.has(c.skill);
  const status = p.ok ? 'accepted' : p.wrong ? 'marked not right' : draft ? 'waiting for your OK' : 'waiting for your review';
  const result = draft
    ? (p.wrong ? 'Drafted; you marked it not right, so don\u2019t send it as it is.' : 'Drafted, not sent: send it from your email.')
    : `${p.wrong ? 'You marked this answer not right: check it against the source. It said: ' : ''}${oneLine(c.body)}`;
  return {
    title: c.title, status, outcome: null, when: day != null && day >= 0 ? DAYS[day] ?? null : null,
    result: short(result),
    skill: `${skillNames[c.skill] ?? c.skill} (a single skill\u2019s answer in a chat, not a workflow run)`,
  };
}

/**
 * This person's recent work, newest first, as the recentRuns tool gives it to the model: workflow runs, and the answers a
 * single skill gave in a chat this week (they aren't runs, but they're what she just got). Runs made in the demo carry no
 * saved summary, so their result is read from what the runner saved (`summariseRun`), as the workflow page does.
 */
export async function recentRunsFor(db: Db, personaId: string, vendor?: string) {
  const runRows = await db.select({ id: t.runs.id, title: t.runs.title, status: t.runs.status, outcome: t.runs.outcome, when: t.runs.whenLabel, day: t.runs.day, state: t.runs.state, summary: t.runs.summary, at: t.runs.startedAt })
    .from(t.runs).where(eq(t.runs.personaId, personaId)).orderBy(desc(t.runs.id)).limit(30);
  const answerRows = await db.select({ id: t.chatMessages.id, payload: t.chatMessages.payload, day: t.chats.day, at: t.chatMessages.createdAt })
    .from(t.chatMessages).innerJoin(t.chats, eq(t.chats.id, t.chatMessages.chatId))
    .where(and(eq(t.chats.personaId, personaId), eq(t.chatMessages.kind, 'canned'), gte(t.chats.day, 0))).orderBy(desc(t.chatMessages.id)).limit(30);
  const skillNames = answerRows.length ? Object.fromEntries((await db.select({ id: t.skills.id, name: t.skills.name }).from(t.skills)).map((s) => [s.id, s.name])) : {};
  const items: { rank: number; tie: number; work: RecentWork }[] = runRows.map((r) => {
    const live = r.summary ? null : summariseRun(r, 0);
    const s = (r.summary ?? live ?? {}) as { result?: string; why?: string };
    return {
      rank: recency(r), tie: r.id,
      work: {
        title: r.title, status: r.status,
        outcome: r.outcome ?? (live && live.outcome !== 'wait' ? live.outcome : null),
        when: r.when ?? (r.day != null && r.day >= 0 ? DAYS[r.day] ?? null : null),
        result: [s.result, s.why].filter(Boolean).map((x) => x!.replace(/\.?$/, '.')).join(' ').slice(0, 200) || null,
      },
    };
  });
  for (const a of answerRows) {
    const work = answerAsWork(a.payload as { key?: string; ok?: boolean; wrong?: boolean }, a.day, skillNames);
    if (work) items.push({ rank: recency({ day: a.day, when: null, at: a.at }), tie: a.id, work });
  }
  // Newest first; among the seeded history (and anything made in the same instant), the lower id first, as before.
  const sorted = items.sort((a, b) => b.rank - a.rank || a.tie - b.tie).map((x) => x.work);
  const w = vendor ? words(vendor) : [];
  const picked = (w.length ? sorted.filter((r) => w.some((x) => r.title.toLowerCase().includes(x))) : sorted).slice(0, MAX_ROWS);
  if (!picked.length) return { result: vendor ? `No recent runs mentioning "${vendor}".` : 'No runs yet.' };
  return picked;
}

export type SkillVersionRead = { version: string; change: string; status: string; learned: boolean; check?: string };

/**
 * A skill's instructions and versions, as the readSkill tool gives them to the model. Statuses are the words the screens
 * use (`versionLabel`), with `learned` from `wentLive`: a version the night suggested stays "proposed" until it's accepted,
 * and the raw word let the model call a suggestion it hadn't applied something the skill had learned.
 */
export async function readSkillFor(db: Db, skill: string) {
  const found = await db.select().from(t.skills).where(or(eq(t.skills.id, skill), ilike(t.skills.name, `%${skill}%`)));
  // An exact id or name first, so "Match" style partial names don't pick an arbitrary skill over the one named in full.
  const k = found.find((x) => x.id === skill || x.name.toLowerCase() === skill.toLowerCase()) ?? found[0];
  if (!k) return { error: `No skill matching "${skill}".`, skills: (await db.select({ name: t.skills.name }).from(t.skills)).map((x) => x.name) };
  const versions = await db.select().from(t.skillVersions).where(eq(t.skillVersions.skillId, k.id)).orderBy(desc(t.skillVersions.version));
  const body = versions.find((v) => v.version === k.liveVersion)?.body ?? versions.find((v) => v.body)?.body ?? null;
  const history: SkillVersionRead[] = versions.slice(0, 8).map((v) => ({ version: `v1.${v.version}`, change: v.change, status: versionLabel(v.status), learned: wentLive(v.status), ...(v.check ? { check: v.check } : {}) }));
  const waiting = history.some((v) => v.status === versionLabel('proposed'));
  return {
    name: k.name, liveVersion: `v1.${k.liveVersion}`, body: body ? body.slice(0, 6000) : null, history,
    ...(waiting ? { note: `Versions marked "${versionLabel('proposed')}" are suggestions: no run uses them until they are accepted. Every run uses v1.${k.liveVersion}.` } : {}),
  };
}

export type SkillChangeRead = { skill: string; version: string; change: string; source: string; when: string; status: string; learned: boolean };

/**
 * What every skill changed this week, across the team, as the skillChanges tool gives it to the model: the versions that
 * carry a demo day as their label (the rule Adoption's "What the skills learned" uses), newest day first, with the
 * screens' status words. "What did Tend learn this week?" from Home has no skill to read with readSkill.
 */
export async function skillChangesFor(db: Db) {
  const [versions, names] = await Promise.all([db.select().from(t.skillVersions), db.select({ id: t.skills.id, name: t.skills.name }).from(t.skills)]);
  const name = Object.fromEntries(names.map((s) => [s.id, s.name]));
  const changes: SkillChangeRead[] = versions
    .filter((v) => DAYS.includes(v.whenLabel ?? ''))
    .sort((a, b) => DAYS.indexOf(b.whenLabel!) - DAYS.indexOf(a.whenLabel!) || b.version - a.version)
    .map((v) => ({ skill: name[v.skillId] ?? v.skillId, version: `v1.${v.version}`, change: v.change, source: v.source, when: v.whenLabel!, status: versionLabel(v.status), learned: wentLive(v.status) }));
  if (!changes.length) return { changes, result: 'No skill has changed this week yet.' };
  const waiting = changes.some((c) => c.status === versionLabel('proposed'));
  return { changes, ...(waiting ? { note: `Versions marked "${versionLabel('proposed')}" are suggestions: no run uses them until they are accepted.` } : {}) };
}

export function readOnlyTools(db: Db, personaId: string) {
  return {
    lookupLedgerAccount: tool({
      description: 'Find a cash account in the fund ledger by name or currency, e.g. "Fund A USD". Returns the custodian, what the ledger shows and the fund. Use it when a question needs the ledger side of a break.',
      inputSchema: z.object({ account: z.string().describe('Account name or part of it, e.g. "Fund A USD"') }),
      execute: async ({ account }) => {
        const all = await db.select().from(t.purchaseOrders);
        const w = words(account);
        const hits = all.filter((a) => w.length ? w.every((x) => JSON.stringify(a).toLowerCase().includes(x)) : false).slice(0, MAX_ROWS);
        return hits.length ? hits : { error: `No ledger account matching "${account}".`, tryOneOf: all.map((a) => a.id).slice(0, 10) };
      },
    }),
    lookupCounterparty: tool({
      description: 'Find a custodian, broker or other counterparty by name, e.g. "Halden Prime". Returns the last four digits of the account in the settlement instructions on file, to compare with what a statement or wire shows.',
      inputSchema: z.object({ name: z.string().describe('Counterparty name or part of it') }),
      execute: async ({ name }) => {
        const all = await db.select().from(t.vendors);
        const w = words(name);
        const hits = all.filter((v) => w.some((x) => v.name.toLowerCase().includes(x))).slice(0, MAX_ROWS);
        return hits.length ? hits : { error: `No counterparty matching "${name}".`, knownCounterparties: all.map((v) => v.name).slice(0, 12) };
      },
    }),
    lookupSettlement: tool({
      description: 'Check whether a trade or wire settled, by its reference (e.g. "FX-55102") or the counterparty name. Returns the settlement date, amount and custodian reference.',
      inputSchema: z.object({ referenceOrCounterparty: z.string().describe('A trade or wire reference, or a counterparty name') }),
      execute: async ({ referenceOrCounterparty }) => {
        const q = referenceOrCounterparty.toLowerCase().trim();
        const w = words(q);
        const hits = PAYMENTS.filter((p) => p.invoice.toLowerCase() === q || w.some((x) => p.vendor.toLowerCase().includes(x) || p.invoice.toLowerCase().includes(x))).slice(0, MAX_ROWS);
        return hits.length ? hits : { result: `No settlement found for "${referenceOrCounterparty}".`, recentReferences: PAYMENTS.slice(0, 6).map((p) => `${p.invoice} (${p.vendor})`) };
      },
    }),
    recentRuns: tool({
      description: 'List this person\u2019s recent work, newest first: workflow runs, and answers a single skill gave in a chat this week (a match Tend made on its own, a position file, a settlement check, a draft), optionally only those mentioning a custodian or broker. Returns title, status, outcome, when, the result in a line, and for an answer the skill that gave it.',
      inputSchema: z.object({ vendor: z.string().optional().describe('Only work whose title mentions this name') }),
      execute: async ({ vendor }) => recentRunsFor(db, personaId, vendor),
    }),
    readSkill: tool({
      description: 'Read a skill\u2019s current instructions (SKILL.md) and what changed in each version, by skill name or id. Use it for "why did it call this timing?", "what changed?" or "has it learned my fix?" questions. Only a version marked learned is used by runs; "Suggested, not live" waits for the person to accept it.',
      inputSchema: z.object({ skill: z.string().describe('Skill name or id, e.g. "Match and explain cash breaks"') }),
      execute: async ({ skill }) => readSkillFor(db, skill),
    }),
    skillChanges: tool({
      description: 'List what every skill changed this week, across the team: each version, what it changed, where it came from, the day, and whether it is live. Use it for "what did Tend learn this week?" when no one skill is named. Only a version marked learned is used by runs.',
      inputSchema: z.object({}),
      execute: async () => skillChangesFor(db),
    }),
    whereStuck: tool({
      description: 'Why Lantern opened this week across Operations, as team totals: each reason, how many people hit it, and what helps. Never names a person. Use it for "where do people get stuck?" or "what is slowing the team down?".',
      inputSchema: z.object({}),
      execute: async () => teamStuckFor(db, personaId),
    }),
  };
}

export type MemoryChange = { kind: 'saved' | 'forgot'; text: string };

/** Memory on purpose: the person says "remember…" or "forget…". Backed by Mem0 (or the local stand-in); every change
 *  is reported back so the chat can show it, and it shows in Access. Amounts and account numbers are removed first. */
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
