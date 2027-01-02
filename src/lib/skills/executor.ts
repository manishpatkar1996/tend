// The skill executor: runs one skill step of a workflow run with the AI SDK.
// Instructions = the skill's live SKILL.md + the workflow's preferences + the person's twin facts.
// Findings skills get a quote check: every quote must appear on the statement line it cites.
import { and, eq, inArray } from 'drizzle-orm';
import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import type { Draft, Finding, RunContext, RunnerDeps, SkillOutput, Step } from '@/lib/runner/types';
import { llmMode, liveModel, mockModel } from '@/lib/ai/models';
import { draftFixture, findingsFixture, NDA_CHECKS } from './fixtures';
import { cashLessons } from './lessons';
import { memory, safely } from '@/lib/ai/memory';

/** Skill instructions are the same for every statement and every replay, so they are cached (read at a tenth of the input price). */
const cached = (content: string) => ({ role: 'system' as const, content, providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' as const } } } });

export const FindingsSchema = z.object({
  findings: z.array(z.object({
    check: z.string().describe('Short id of the check, e.g. fx'),
    name: z.string().describe('The check as the person reads it, e.g. FX settlements'),
    status: z.enum(['fine', 'amber', 'red', 'escalate', 'couldnt']),
    note: z.string().describe('One plain sentence: what you found and what to do'),
    line: z.number().nullable().describe('The statement line number the quote comes from'),
    quote: z.string().nullable().describe('Exact words from that line, copied character for character'),
  })),
});
export const DraftSchema = z.object({ to: z.string(), subject: z.string(), body: z.string() });

/** Skills whose output is a list of findings on a document. */
const FINDINGS_SKILLS = new Set(['nda', 'license']);

export type SkillContext = { skillId: string; version: number; name: string; body: string; prefs: string[]; facts: string[]; remembered?: string[] };

export async function skillContext(db: Db, skillId: string, workflowId: string | null, personaId: string, version?: number): Promise<SkillContext> {
  const [skill] = await db.select().from(t.skills).where(eq(t.skills.id, skillId));
  if (!skill) throw new Error(`Skill ${skillId} not found`);
  const v = version ?? skill.liveVersion;
  const [sv] = await db.select().from(t.skillVersions).where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.version, v)));
  const prefs = workflowId ? (await db.select().from(t.workflowPrefs).where(and(eq(t.workflowPrefs.workflowId, workflowId), eq(t.workflowPrefs.personaId, personaId)))).map((p) => p.text) : [];
  const facts = (await db.select().from(t.twinFacts).where(and(eq(t.twinFacts.personaId, personaId), inArray(t.twinFacts.section, ['work', 'everywhere', 'skill']), eq(t.twinFacts.status, 'ok'))))
    .filter((f) => f.section !== 'skill' || f.skillId === skillId)
    .map((f) => f.text);
  return { skillId, version: v, name: skill.name, body: sv?.body ?? (await liveBody(db, skillId)) ?? skill.description, prefs, facts };
}

export function instructionsFor(c: SkillContext) {
  return [
    c.body,
    c.prefs.length ? `## How this person likes this workflow done\n${c.prefs.map((p) => `- ${p}`).join('\n')}` : '',
    c.facts.length ? `## About this person\n${c.facts.map((p) => `- ${p}`).join('\n')}` : '',
    c.remembered?.length ? `## Remembered from this person's earlier chats\n${c.remembered.map((p) => `- ${p}`).join('\n')}\nUse these only where they bear on this document.` : '',
    '## Limits\n- You only read. You never send, approve or pay anything.\n- Quote the document exactly. If you cannot find words to quote, set quote and line to null.',
  ].filter(Boolean).join('\n\n');
}

const norm = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

/** Every quote must appear on the line it cites. Findings without a quote pass. */
export function quoteCheck(findings: Finding[], lines: [number, string, string][]): Finding[] {
  return findings.map((f) => {
    if (!f.quote) return { ...f, quoteOk: true };
    const line = lines.find(([n]) => n === f.line);
    const text = line ? norm(`${line[1]}: ${line[2]}`) : '';
    return { ...f, quoteOk: !!line && text.includes(norm(f.quote)) };
  });
}

const wantsShort = (c: SkillContext) => /120 words|short email|keep (it|emails) short/i.test([...c.prefs, ...c.facts].join(' '));

type Usage = { inputTokens?: number; outputTokens?: number };
export type ExecutorResult = SkillOutput & { usage?: Usage };

/** The most recent body a skill has (versions without a body of their own inherit it). */
export async function liveBody(db: Db, skillId: string) {
  const rows = await db.select().from(t.skillVersions).where(eq(t.skillVersions.skillId, skillId));
  return rows.filter((r) => r.body).sort((a, b) => b.version - a.version)[0]?.body ?? null;
}

type Doc = typeof t.documents.$inferSelect;

/** Check one document with a given skill version: the findings call used by workflow runs, replays and the eval. */
export async function checkDocument(db: Db, o: { skillId: string; doc: Doc; context: SkillContext; missingOptional?: string[]; model?: LanguageModel; live?: boolean }) {
  const { doc, context: c } = o;
  const po = doc.po ? (await db.select().from(t.purchaseOrders).where(eq(t.purchaseOrders.id, doc.po.split(',')[0].trim())))[0] : undefined;
  const vendor = (await db.select().from(t.vendors)).find((v) => doc.who.toLowerCase().startsWith(v.name.toLowerCase().split(' ')[0]));
  const missing = o.missingOptional ?? [];
  const prompt = [
    `Check this ${doc.kind.replace('_', ' ')}. Return one finding per check in your instructions that applies to it.`,
    o.skillId === 'nda' ? `Check ids: ${NDA_CHECKS.map(([id]) => id).join(', ')}.` : '',
    `# ${doc.title} (${doc.fileName})`,
    ...doc.lines.map(([n, h, text]) => `Line ${n}. ${h}: ${text}`),
    po ? `# Cash ledger account\n${JSON.stringify(po)}` : '# Cash ledger account\nNot available: mark checks that need the ledger as couldnt.',
    vendor ? `# Counterparty and settlement instructions on file\n${JSON.stringify(vendor)}` : '',
    missing.length ? `# Not attached\n${missing.join(', ')}. Mark the checks that need these as couldnt or amber, and say so.` : '',
  ].filter(Boolean).join('\n');
  const live = o.live ?? (llmMode() === 'live' && !o.model);
  const fixture = doc.fileData && !doc.checks.length ? uploadFixture(doc) : findingsFixture(doc, cashLessons(c.body));
  const model = o.model ?? (live ? liveModel('skill') : mockModel(JSON.stringify({ findings: fixture })));
  // An uploaded PDF goes along with its text: Claude reads the layout, and quotes come from the numbered lines.
  const messages = doc.fileData
    ? [{ role: 'user' as const, content: [{ type: 'text' as const, text: `${prompt}\n\nThe original PDF is attached. Quote from the numbered lines above, not from the PDF.` }, { type: 'file' as const, data: doc.fileData, mediaType: doc.mediaType ?? 'application/pdf', filename: doc.fileName }] }]
    : [{ role: 'user' as const, content: prompt }];
  const call = () => generateText({ model, telemetry: { isEnabled: true, functionId: `skill-${o.skillId}` }, instructions: cached(instructionsFor(c)), messages, output: Output.object({ schema: FindingsSchema }) });
  // A malformed structured answer gets one more try before the step fails.
  const res = await call().catch((e) => { if (live) return call(); throw e; });
  return { findings: quoteCheck(res.output.findings, doc.lines), usage: { inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens } };
}

/** Mock mode on an uploaded PDF: show what was read, and say the checks themselves need the live model. */
export function uploadFixture(doc: Doc): Finding[] {
  const pages = new Set(doc.lines.map((l) => l[1])).size;
  const [n, , first] = doc.lines[0] ?? [1, '', ''];
  return [
    { check: 'read', name: 'Read the PDF', status: 'fine', note: `Read ${doc.lines.length} lines across ${pages} page${pages === 1 ? '' : 's'}`, line: n, quote: first.slice(0, 60) || null },
    { check: 'account', name: 'Ledger account', status: doc.po ? 'fine' : 'amber', note: doc.po ? `The statement is for ${doc.po}` : 'No account named on the statement', line: null, quote: null },
    { check: 'live', name: 'The other checks', status: 'couldnt', note: 'This demo is in mock mode, which reads uploaded PDFs but doesn\u2019t check them. With the live model, every check runs on them', line: null, quote: null },
  ];
}

/** Run one skill step. `model` overrides the provider (tests). */
export async function runSkillStep(ctx: RunContext, step: Step, o: { model?: LanguageModel } = {}): Promise<ExecutorResult> {
  const { db, run } = ctx;
  const skillId = step.skillId!;
  const c = await skillContext(db, skillId, run.workflowId, run.personaId);
  const [doc] = run.documentId ? await db.select().from(t.documents).where(eq(t.documents.id, run.documentId)) : [];
  // Memories about this vendor and kind of work (Mem0), for this person's run only.
  const q = `${doc?.who ?? ''} ${c.name}`.trim();
  c.remembered = (await safely('search', () => memory().search(run.personaId, q, 4), [], (msg) => db.insert(t.events).values({ runId: run.id, type: 'memory_error', data: { msg } }))).map((m) => m.text);
  if (c.remembered.length) await db.insert(t.events).values({ runId: run.id, type: 'memory_search', data: { query: q, found: c.remembered.length, memories: c.remembered } });
  const live = llmMode() === 'live' && !o.model;

  if (FINDINGS_SKILLS.has(skillId)) {
    if (!doc) throw new Error('This skill needs a document');
    const r = await checkDocument(db, { skillId, doc, context: c, missingOptional: ctx.state.missingOptional, model: o.model });
    return { kind: 'findings', findings: r.findings, version: c.version, usage: r.usage };
  }

  // Draft skills (Draft a custodian query): write from the findings that aren't fine.
  const issues = (ctx.state.findings ?? []).filter((f) => (f.editedTo ?? f.status) !== 'fine');
  const prompt = [
    `Write a query to ${doc?.who ?? 'the custodian'} about ${doc ? doc.title : 'this statement'}. Draft only: it will not be sent.`,
    issues.length ? `# Breaks to raise\n${issues.map((f) => `- ${f.name ?? f.check} (${f.editedTo ?? f.status}): ${f.note}${f.quote ? ` [line ${f.line}: "${f.quote}"]` : ''}`).join('\n')}` : '# No open breaks: write a short confirmation.',
  ].join('\n');
  const fixture: Draft = draftFixture({ id: doc?.id ?? 'larkspur', who: doc?.who ?? '' }, wantsShort(c));
  const model = o.model ?? (live ? liveModel('skill') : mockModel(JSON.stringify(fixture)));
  const res = await generateText({ model, telemetry: { isEnabled: true, functionId: `skill-${skillId}` }, instructions: cached(instructionsFor(c)), prompt, output: Output.object({ schema: DraftSchema }) });
  return { kind: 'draft', draft: res.output, version: c.version, usage: { inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens } };
}

/** Which of the workflow's inputs are present. The demo's connectors are fixtures: the fund ledger only if the person gave access. */
export async function gatherInputs(ctx: RunContext): Promise<Record<string, boolean>> {
  const { db, run, workflow } = ctx;
  const [twin] = await db.select().from(t.twins).where(eq(t.twins.personaId, run.personaId));
  const [doc] = run.documentId ? await db.select().from(t.documents).where(eq(t.documents.id, run.documentId)) : [];
  const found: Record<string, boolean> = {};
  for (const i of workflow.inputs) {
    const n = i.name.toLowerCase();
    if (/eur statement/.test(n)) found[i.name] = !!doc && doc.couldnt.length === 0;
    else if (/statement|notice|position file/.test(n)) found[i.name] = !!doc;
    else if (/ledger/.test(n)) found[i.name] = !!twin?.access?.coupa;
    else found[i.name] = true;
  }
  return found;
}

/** An "Only when" the code doesn't know, asked of Haiku as yes or no against the run so far. */
export async function evaluateCondition(ctx: RunContext, whenText: string, o: { model?: LanguageModel } = {}) {
  const model = o.model ?? liveModel('fast');
  const res = await generateText({
    model,
    telemetry: { isEnabled: true, functionId: 'only-when' },
    system: 'You decide whether a workflow step should run. Answer only from the run state given. When unsure, answer run: true.',
    prompt: `Step condition: ${whenText}\nRun state: ${JSON.stringify({ inputs: ctx.state.inputs, missingOptional: ctx.state.missingOptional, findings: ctx.state.findings?.map((f) => ({ check: f.check, status: f.editedTo ?? f.status, note: f.note })) })}`,
    output: Output.object({ schema: z.object({ run: z.boolean(), why: z.string() }) }),
  });
  await ctx.db.insert(t.events).values({ runId: ctx.run.id, type: 'condition_model', data: { when: whenText, run: res.output.run, why: res.output.why, inputTokens: res.usage.inputTokens ?? null, outputTokens: res.usage.outputTokens ?? null } });
  return res.output.run;
}

/** The runner's dependencies wired to the real executor. Unknown conditions go to Haiku only in live mode. */
export function runnerDeps(o: { model?: LanguageModel; conditionModel?: LanguageModel } = {}): RunnerDeps {
  const useModel = !!o.conditionModel || (llmMode() === 'live' && !o.model);
  return { gather: gatherInputs, runSkill: (ctx, step) => runSkillStep(ctx, step, o), evaluateCondition: useModel ? (ctx, when) => evaluateCondition(ctx, when, { model: o.conditionModel }) : undefined };
}
