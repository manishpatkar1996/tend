// The overnight run. It reads the day's signals (edits, flags, accepts, draft edits) and runs, removes names and
// numbers, sorts them into skill gaps, preferences, missing context and one-offs, drafts skill changes, replays them
// against keepers, and writes each person's suggestions for the morning. It never applies a change by itself.
import { and, eq, inArray, isNull, lte, ne } from 'drizzle-orm';
import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { llmMode, liveModel } from '@/lib/ai/models';
import { proposeChain, replay } from '@/lib/skills/update';
import { plural, runStanding } from '@/lib/stats';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];
export type Bucket = 'skill_gap' | 'preference' | 'missing_context' | 'one_off' | 'keeper';
const AFTER_HOURS = 'FX breaks: look for a conversion fee on the statement before calling a break timing; a fee is red until it is booked, and suggest querying the broker.';
const BANK = 'Changed settlement instructions: never mark them amber and match; escalate to Treasury to verify by call-back on the number already on file.';

/** Remove counterparty names, amounts and account numbers from a signal before it is used across people. */
export function scrub(text: string, vendors: string[]) {
  let out = text.replace(/\$\s?\d{1,3}(?:,\d{3})+(?:\.\d+)?|\$\s?\d+(?:\.\d+)?/g, 'an amount').replace(/\b(account|acct)\s*(ending|no\.?|number)?\s*\d{3,}\b/gi, 'an account').replace(/\b[A-Z]{2,3}-\d{3,5}\b/g, 'a reference');
  for (const v of vendors) if (v) out = out.replace(new RegExp(v.split(' ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'a counterparty');
  return out;
}

type Sig = typeof t.signals.$inferSelect;
const describe = (s: Sig) => {
  const p = s.payload as Record<string, unknown>;
  if (s.type === 'edit') return `Changed ${p.check} from ${p.from} to ${p.to}${p.reason ? ` because ${p.reason}` : ''}`;
  if (s.type === 'flag') return `Flagged ${p.check} as "${p.reason}"`;
  if (s.type === 'draft_edit') return 'Edited a custodian query draft';
  if (s.type === 'not_right') return `Said an answer from ${p.skillId} was not right`;
  return s.type === 'pin' ? 'Pinned a saved answer' : 'Accepted with no changes';
};

/** Sort signals into buckets. Rules in mock mode; Haiku when live (logged). */
export async function sortSignals(sigs: Sig[], o: { model?: LanguageModel } = {}): Promise<Bucket[]> {
  const rule = (s: Sig): Bucket => {
    const p = s.payload as Record<string, unknown>;
    if (s.type === 'accept' || s.type === 'pin') return 'keeper';
    if (s.type === 'edit') return 'skill_gap';
    if (s.type === 'flag') return /missed|escalat/i.test(String(p.reason)) ? 'skill_gap' : 'one_off';
    if (s.type === 'draft_edit') return 'preference';
    return 'one_off';
  };
  if (!(o.model || llmMode() === 'live') || !sigs.length) return sigs.map(rule);
  const res = await generateText({
    model: o.model ?? liveModel('fast'),
    telemetry: { isEnabled: true, functionId: 'night-sort' },
    system: 'Sort feedback on an AI cash break match. skill_gap: the skill got a rule wrong and the fix would apply to any statement. preference: how this person likes output written. missing_context: an input was missing. one_off: specific to this case. keeper: accepted as right.',
    prompt: sigs.map((s, i) => `${i}. ${s.scrubbed ?? describe(s)}`).join('\n'),
    output: Output.object({ schema: z.object({ items: z.array(z.object({ i: z.number(), bucket: z.enum(['skill_gap', 'preference', 'missing_context', 'one_off', 'keeper']) })) }) }),
  });
  return sigs.map((s, i) => res.output.items.find((x) => x.i === i)?.bucket ?? rule(s));
}

/**
 * The night's first line: what happened to the day's runs. A run counts as reviewed only when someone accepted, changed
 * or flagged it (each leaves a signal); one left waiting for review or stopped before a result says so, rather than being
 * summed up as "accepted with no corrections". Uses Adoption's words for runs not decided yet.
 */
export function readRunsLine(runs: { id: number; status: string; state: unknown }[], sigs: { runId: number | null; type: string }[]) {
  if (!runs.length) return 'No runs today';
  const fixed = new Set(sigs.filter((s) => s.type === 'edit' || s.type === 'flag').map((s) => s.runId));
  const decided = new Set(sigs.filter((s) => s.type === 'accept' || s.type === 'edit' || s.type === 'flag').map((s) => s.runId));
  const standing = (r: (typeof runs)[number]) => (decided.has(r.id) ? 'reviewed' : r.status === 'failed' ? 'stopped' : runStanding(r.status, r.state as { waitingFor?: { kind: string } } | null));
  const corrected = runs.filter((r) => fixed.has(r.id)).length;
  const waiting = runs.filter((r) => standing(r) === 'waiting_review').length;
  const stopped = runs.filter((r) => standing(r) === 'stopped').length;
  const clean = runs.length - corrected - waiting - stopped;
  const head = plural(runs.length, 'run');
  if (!waiting && !stopped) return `${head}, ${corrected ? `${corrected} with corrections or flags` : 'accepted with no corrections'}`;
  if (waiting === runs.length) return runs.length === 1 ? `${head}, waiting for review` : `${head}, all waiting for review`;
  if (stopped === runs.length) return runs.length === 1 ? `${head}, stopped before a result` : `${head}, all stopped before a result`;
  const parts = [clean ? `${clean} accepted with no corrections` : '', corrected ? `${corrected} with corrections or flags` : '', waiting ? `${waiting} waiting for review` : '', stopped ? `${stopped} stopped before a result` : ''];
  return `${head}: ${parts.filter(Boolean).join(', ')}`;
}

/** Run the night for the current demo day, then move the demo to the next morning. */
export async function runNight(db: Db, o: { model?: LanguageModel; advance?: boolean } = {}) {
  const [state] = await db.select().from(t.demoState).where(eq(t.demoState.id, 1));
  const day = state?.day ?? 0;
  const next = Math.min(day + 1, 3);
  const [night] = await db.insert(t.nights).values({ day }).returning();
  const steps: [string, string][] = [];
  const vendors = (await db.select().from(t.documents)).map((d) => d.who).concat((await db.select().from(t.vendors)).map((v) => v.name));

  // 1. Read the day.
  const runs = await db.select().from(t.runs).where(eq(t.runs.day, day));
  const sigs = await db.select().from(t.signals).where(isNull(t.signals.nightId));
  steps.push(['Read today\u2019s runs', readRunsLine(runs, sigs)]);

  // 2. Scrub and sort.
  for (const s of sigs) await db.update(t.signals).set({ scrubbed: scrub(describe(s) + ' ' + JSON.stringify(s.payload), vendors), nightId: night.id }).where(eq(t.signals.id, s.id));
  const scrubbed = await db.select().from(t.signals).where(eq(t.signals.nightId, night.id));
  const buckets = await sortSignals(scrubbed, o);
  for (const [i, s] of scrubbed.entries()) await db.update(t.signals).set({ bucket: buckets[i] }).where(eq(t.signals.id, s.id));
  const missing = runs.filter((r) => ((r.state as { missingOptional?: string[] }).missingOptional ?? []).length > 0);
  const count = (b: Bucket) => buckets.filter((x) => x === b).length;
  const parts = [[count('skill_gap'), 'skill gap'], [count('preference'), 'preference'], [missing.length, 'missing context'], [count('one_off'), 'one-off']].filter(([n]) => (n as number) > 0).map(([n, w]) => `${n} ${w}${(n as number) > 1 && w !== 'missing context' ? 's' : ''}`);
  steps.push(['Sorted the signals', parts.length ? parts.join(', ') : count('keeper') ? 'Nothing to change. The accepted answers are now saved answers' : 'Nothing to sort']);

  // 3. Draft skill changes from the gaps on the cash skill.
  const [nda] = await db.select().from(t.skills).where(eq(t.skills.id, 'nda'));
  const live = await db.select().from(t.skillVersions).where(eq(t.skillVersions.skillId, 'nda'));
  const has = (rule: string) => live.some((v) => v.change === rule && ['live', 'superseded', 'proposed'].includes(v.status)) || (rule === AFTER_HOURS && nda.liveVersion >= 4 && live.some((v) => /fx fee|conversion fee/i.test(v.change) && v.status === 'live'));
  const gaps = scrubbed.filter((s, i) => buckets[i] === 'skill_gap' && (s.payload as { skillId?: string }).skillId === 'nda');
  const rules: string[] = [];
  if (gaps.some((s) => (s.payload as { check?: string }).check === 'fx') && !has(AFTER_HOURS)) rules.push(AFTER_HOURS);
  if (gaps.some((s) => (s.payload as { check?: string }).check === 'ssi') && !has(BANK)) rules.push(BANK);
  const people = new Set(gaps.map((s) => s.personaId));
  const proposals: (typeof t.proposals.$inferInsert)[] = [];
  if (rules.length) {
    for (const r of rules) steps.push(['Drafted a change to Match and explain cash breaks', r.split(':')[0] + ': ' + r.split(':')[1].trim().split(';')[0].split(',')[0]]);
    steps.push(['Removed names and numbers', 'Suggestions mention \u201ca counterparty\u201d and \u201can amount\u201d, never who or how much']);
    const versions = await proposeChain(db, { skillId: 'nda', rules, source: `Learned from ${[...people].length > 1 ? 'colleagues\u2019' : 'Sarah\u2019s'} ${gaps.some((g) => g.type === 'edit') && gaps.some((g) => g.type === 'flag') ? 'edit and flag' : gaps.some((g) => g.type === 'edit') ? 'edit' : 'flag'}`, createdBy: 'night', whenLabel: DAYS[next] });
    const top = versions[versions.length - 1];
    if (nda.approvalRequired) {
      steps.push(['Held for approval', '\u201cChanges need approval\u201d is on for this skill']);
      proposals.push({ id: `n${night.id}-held`, personaId: 'sarah', workflowId: 'nda', kind: 'held', title: 'Your feedback produced a change to Match and explain cash breaks. It\u2019s waiting for approval because this skill needs it.', status: 'info', day: next, nightId: night.id });
    } else {
      const r = await replay(db, { skillId: 'nda', version: top, personaId: 'sarah', model: o.model });
      steps.push([`Checked against ${r.total} saved answers`, r.applied ? `All still right. Suggested to Sarah as v1.${top}` : `${r.pass} still right. Held, not suggested`]);
      if (r.applied) {
        const corv = (await db.select().from(t.chats).where(and(eq(t.chats.personaId, 'sarah'), eq(t.chats.documentId, 'corvane')))).length > 0;
        const two = rules.length > 1;
        const flagged = (await db.select().from(t.runFeedback).where(eq(t.runFeedback.personaId, 'sarah'))).some((f) => f.answer !== 'yes');
        proposals.push({ id: `n${night.id}-skill`, personaId: 'sarah', workflowId: 'nda', kind: 'skill_change', title: two ? 'Two fixes for Match and explain cash breaks: check for an FX fee before calling a break timing, and changed settlement instructions go to Treasury' : rules[0] === BANK ? 'Send changed settlement instructions to Treasury, instead of marking them Explained' : 'Check for an FX fee before calling a break timing', detail: `From your ${gaps.some((g) => g.type === 'edit') && gaps.some((g) => g.type === 'flag') ? 'edit and flag' : gaps.some((g) => g.type === 'edit') ? 'edit' : 'flag'} on the Halden statement. Checked against ${r.total} saved answers: ${r.pass === r.total ? 'all still right' : `${r.pass} still right`}.${corv ? ' Accepting also re-runs the Halden statement.' : ''}${flagged ? ' This fixes what you flagged on Tuesday.' : ''}`, tag: `Updates skill: Match and explain cash breaks, to v1.${top}`, apply: 'skill', diff: { skillId: 'nda', versions, rules }, replay: { pass: r.pass, total: r.total }, status: 'open', day: next, nightId: night.id });
        if (corv) steps.push(['Prepared a re-run of the Halden statement', 'It runs when Sarah accepts the fix']);
      }
    }
  }

  // 4. Preferences, missing context, questions.
  if (day === 1 && runs.some((r) => r.documentId === 'corvane')) {
    steps.push(['Learned a preference for Sarah', 'Draft a custodian query: under 120 words, no opening pleasantry. Waiting for her OK']);
    proposals.push({ id: `n${night.id}-p120`, personaId: 'sarah', workflowId: 'nda', kind: 'preference', title: 'Keep custodian queries under 120 words, with no opening pleasantry', detail: 'You cut the drafts down this way 3 times.', tag: 'Adds a preference: Daily cash breaks', apply: 'p120', status: 'open', day: next, nightId: night.id });
    proposals.push({ id: `n${night.id}-ask`, personaId: 'sarah', workflowId: 'nda', kind: 'ask', title: 'Two colleagues matched FX differences under $25 as rounding this week. Should those count as matched?', detail: 'Your answer goes into tonight\u2019s run.', tag: 'Question about Match and explain cash breaks', status: 'open', day: next, nightId: night.id });
  }
  if (missing.length) {
    steps.push(['Missing context, no change', 'A tip for Mike: wait for the EUR statement before matching']);
    proposals.push({ id: `n${night.id}-tip`, personaId: 'mike', kind: 'tip', title: 'Wait for the EUR statement before matching.', detail: 'A match this week couldn\u2019t check the EUR lines without it.', status: 'info', day: next, nightId: night.id });
  }
  const keeperRuns = new Set((await db.select({ runId: t.keepers.runId }).from(t.keepers)).map((k) => k.runId));
  const accepted = runs.filter((r) => r.personaId === 'sarah' && r.documentId === 'larkspur' && keeperRuns.has(r.id));
  if (day === 0 && accepted.length) proposals.push({ id: `n${night.id}-keeper`, personaId: 'sarah', kind: 'info', title: 'Your Northbridge match is now a saved answer.', detail: 'Future changes to Match and explain cash breaks are tested against it. Nothing else needed changing.', status: 'info', day: next, nightId: night.id });
  if (day >= 2 && state?.autoRun) proposals.push({ id: `n${night.id}-auto`, personaId: 'sarah', kind: 'info', title: 'On its own matched 2 new statements this morning.', detail: 'Both are in Ready for you. One matched every line, so there\u2019s nothing to clear.', status: 'info', day: next, nightId: night.id });
  steps.push(proposals.some((p) => p.status === 'open') ? ['Put each suggestion in Things to improve', 'Nothing changes until the person accepts'] : ['Prepared each person\u2019s update', 'Ready for the morning']);

  // 5. Yesterday's notes and answered items make way; open suggestions carry over.
  await db.update(t.proposals).set({ status: 'archived' }).where(and(lte(t.proposals.day, day), ne(t.proposals.status, 'open'), inArray(t.proposals.kind, ['info', 'tip', 'held', 'changed', 'preference', 'skill_change', 'access', 'ask'])));
  if (proposals.length) await db.insert(t.proposals).values(proposals);
  await db.update(t.nights).set({ steps, finishedAt: new Date() }).where(eq(t.nights.id, night.id));
  if (o.advance !== false) {
    await db.update(t.demoState).set({ day: next }).where(eq(t.demoState.id, 1));
    // "Later today" means today: items set aside come back to Today in the morning (a follow-up carries over with its id).
    if (next !== day) await db.delete(t.startedTasks).where(eq(t.startedTasks.state, 'later'));
  }
  return { night: night.id, day, next, steps, proposals: proposals.length };
}
