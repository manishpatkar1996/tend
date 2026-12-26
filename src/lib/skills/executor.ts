// The skill executor: runs one skill step of a workflow run with the AI SDK.
// Instructions = the skill's live SKILL.md + the workflow's preferences + the person's twin facts.
// Findings skills get a quote check: every quote must appear on the invoice line it cites.
import { and, eq, inArray } from 'drizzle-orm';
import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import type { Draft, Finding, RunContext, RunnerDeps, SkillOutput, Step } from '@/lib/runner/types';
import { llmMode, liveModel, mockModel } from '@/lib/ai/models';
import { draftFixture, findingsFixture } from './fixtures';

export const FindingsSchema = z.object({
  findings: z.array(z.object({
    check: z.string().describe('Short id of the check, e.g. terms'),
    name: z.string().describe('The check as the person reads it, e.g. Payment terms'),
    status: z.enum(['fine', 'amber', 'red', 'escalate', 'couldnt']),
    note: z.string().describe('One plain sentence: what you found and what to do'),
    line: z.number().nullable().describe('The invoice line number the quote comes from'),
    quote: z.string().nullable().describe('Exact words from that line, copied character for character'),
  })),
});
export const DraftSchema = z.object({ to: z.string(), subject: z.string(), body: z.string() });

/** Skills whose output is a list of findings on a document. */
const FINDINGS_SKILLS = new Set(['nda', 'license']);

export type SkillContext = { skillId: string; version: number; name: string; body: string; prefs: string[]; facts: string[] };

export async function skillContext(db: Db, skillId: string, workflowId: string | null, personaId: string): Promise<SkillContext> {
  const [skill] = await db.select().from(t.skills).where(eq(t.skills.id, skillId));
  if (!skill) throw new Error(`Skill ${skillId} not found`);
  const [sv] = await db.select().from(t.skillVersions).where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.version, skill.liveVersion)));
  const prefs = workflowId ? (await db.select().from(t.workflowPrefs).where(and(eq(t.workflowPrefs.workflowId, workflowId), eq(t.workflowPrefs.personaId, personaId)))).map((p) => p.text) : [];
  const facts = (await db.select().from(t.twinFacts).where(and(eq(t.twinFacts.personaId, personaId), inArray(t.twinFacts.section, ['work', 'everywhere', 'skill']), eq(t.twinFacts.status, 'ok'))))
    .filter((f) => f.section !== 'skill' || f.skillId === skillId)
    .map((f) => f.text);
  return { skillId, version: skill.liveVersion, name: skill.name, body: sv?.body ?? skill.description, prefs, facts };
}

export function instructionsFor(c: SkillContext) {
  return [
    c.body,
    c.prefs.length ? `## How this person likes this workflow done\n${c.prefs.map((p) => `- ${p}`).join('\n')}` : '',
    c.facts.length ? `## About this person\n${c.facts.map((p) => `- ${p}`).join('\n')}` : '',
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

/** Run one skill step. `model` overrides the provider (tests). */
export async function runSkillStep(ctx: RunContext, step: Step, o: { model?: LanguageModel } = {}): Promise<ExecutorResult> {
  const { db, run } = ctx;
  const skillId = step.skillId!;
  const c = await skillContext(db, skillId, run.workflowId, run.personaId);
  const [doc] = run.documentId ? await db.select().from(t.documents).where(eq(t.documents.id, run.documentId)) : [];
  const live = llmMode() === 'live' && !o.model;

  if (FINDINGS_SKILLS.has(skillId)) {
    if (!doc) throw new Error('This skill needs a document');
    const po = doc.po ? (await db.select().from(t.purchaseOrders).where(eq(t.purchaseOrders.id, doc.po.split(',')[0].trim())))[0] : undefined;
    const vendor = (await db.select().from(t.vendors)).find((v) => doc.who.toLowerCase().startsWith(v.name.toLowerCase().split(' ')[0]));
    const missing = ctx.state.missingOptional ?? [];
    const prompt = [
      `Check this ${doc.kind.replace('_', ' ')}. Return one finding per check in your instructions.`,
      `# ${doc.title} (${doc.fileName})`,
      ...doc.lines.map(([n, h, text]) => `Line ${n}. ${h}: ${text}`),
      po ? `# Purchase order\n${JSON.stringify(po)}` : '# Purchase order\nNot available: mark checks that need it as couldnt.',
      vendor ? `# Vendor record\n${JSON.stringify(vendor)}` : '',
      missing.length ? `# Not attached\n${missing.join(', ')}. Mark the checks that need these as couldnt or Amber, and say so.` : '',
    ].filter(Boolean).join('\n');
    const model = o.model ?? (live ? liveModel('skill') : mockModel(JSON.stringify({ findings: findingsFixture(doc, c.version) })));
    const res = await generateText({ model, system: instructionsFor(c), prompt, output: Output.object({ schema: FindingsSchema }) });
    const findings = quoteCheck(res.output.findings, doc.lines);
    return { kind: 'findings', findings, version: c.version, usage: { inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens } };
  }

  // Draft skills (Email the vendor): write from the findings that aren't fine.
  const issues = (ctx.state.findings ?? []).filter((f) => (f.editedTo ?? f.status) !== 'fine');
  const prompt = [
    `Write an email to ${doc?.who ?? 'the vendor'} about ${doc ? doc.title : 'this document'}. Draft only: it will not be sent.`,
    issues.length ? `# Issues to raise\n${issues.map((f) => `- ${f.name ?? f.check} (${f.editedTo ?? f.status}): ${f.note}${f.quote ? ` [line ${f.line}: "${f.quote}"]` : ''}`).join('\n')}` : '# No issues: write a short confirmation.',
  ].join('\n');
  const fixture: Draft = draftFixture({ id: doc?.id ?? 'larkspur', who: doc?.who ?? '' }, wantsShort(c));
  const model = o.model ?? (live ? liveModel('skill') : mockModel(JSON.stringify(fixture)));
  const res = await generateText({ model, system: instructionsFor(c), prompt, output: Output.object({ schema: DraftSchema }) });
  return { kind: 'draft', draft: res.output, version: c.version, usage: { inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens } };
}

/** Which of the workflow's inputs are present. The demo's connectors are fixtures: Coupa only if the twin has access. */
export async function gatherInputs(ctx: RunContext): Promise<Record<string, boolean>> {
  const { db, run, workflow } = ctx;
  const [twin] = await db.select().from(t.twins).where(eq(t.twins.personaId, run.personaId));
  const [doc] = run.documentId ? await db.select().from(t.documents).where(eq(t.documents.id, run.documentId)) : [];
  const found: Record<string, boolean> = {};
  for (const i of workflow.inputs) {
    const n = i.name.toLowerCase();
    if (/invoice|credit note|statement/.test(n) && !/original/.test(n)) found[i.name] = !!doc;
    else if (/purchase order/.test(n)) found[i.name] = !!twin?.access?.coupa;
    else if (/timesheet|callout|delivery note/.test(n)) found[i.name] = !!doc && doc.couldnt.length === 0;
    else found[i.name] = true;
  }
  return found;
}

/** The runner's dependencies wired to the real executor. */
export function runnerDeps(o: { model?: LanguageModel } = {}): RunnerDeps {
  return { gather: gatherInputs, runSkill: (ctx, step) => runSkillStep(ctx, step, o) };
}
