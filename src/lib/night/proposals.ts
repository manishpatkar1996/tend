// Accepting or rejecting a suggestion from Things to improve (Home) or a workflow's suggestions.
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { applyChain, undoVersion } from '@/lib/skills/update';
import { lessonsInRule } from '@/lib/skills/lessons';
import { rerunWithLiveSkill } from '@/lib/chat/service';
import { DAYS } from './index';

export async function acceptProposal(db: Db, personaId: string, id: string) {
  const [p] = await db.select().from(t.proposals).where(and(eq(t.proposals.id, id), eq(t.proposals.personaId, personaId)));
  if (!p || p.status !== 'open') return null;
  const [state] = await db.select().from(t.demoState).where(eq(t.demoState.id, 1));
  const when = DAYS[state?.day ?? 0];
  let result = 'Done.';
  let chatId: string | null = null;
  const addPref = async (text: string, source: string) => db.insert(t.workflowPrefs).values({ workflowId: p.workflowId ?? 'nda', personaId, text, source, whenLabel: when });

  if (p.apply === 'coupa') {
    const [tw] = await db.select().from(t.twins).where(eq(t.twins.personaId, personaId));
    await db.update(t.twins).set({ access: { ...tw.access, coupa: true } }).where(eq(t.twins.personaId, personaId));
    result = 'Done. Tend can read the Fund A cash ledger, read only.';
  } else if (p.apply === 'copy') {
    await addPref('Copy the budget owner when a line is held', 'Accepted from a suggestion');
    result = 'Added to your Daily cash breaks preferences.';
  } else if (p.apply === 'p120') {
    await addPref('Custodian queries: under 120 words, no opening pleasantry', 'Learned from 3 edited drafts');
    result = 'Added to your Daily cash breaks preferences.';
  } else if (p.apply === 'skill') {
    const d = p.diff as { skillId: string; versions: number[]; rules?: string[] };
    // Say only what this fix learned: a flag alone teaches Treasury, an edit alone the FX fee.
    const rules = d.rules ?? [];
    const fx = rules.some((x) => lessonsInRule(x).fx);
    const ssi = rules.some((x) => lessonsInRule(x).ssi);
    const learned = [fx && 'it checks for an FX fee before calling a break timing', ssi && 'changed settlement instructions go to Treasury'].filter(Boolean).join(', and ');
    const r = p.replay ?? { pass: 0, total: 0 };
    await applyChain(db, d.skillId, d.versions, `Checked against ${r.total} saved answers: ${r.pass === r.total ? 'all still right' : `${r.pass} still right`}`);
    await db.update(t.skillVersions).set({ source: `Overnight, from your feedback. Accepted by ${personaId === 'sarah' ? 'Sarah' : personaId}` }).where(and(eq(t.skillVersions.skillId, d.skillId), eq(t.skillVersions.createdBy, 'night')));
    const top = d.versions[d.versions.length - 1];
    chatId = await rerunWithLiveSkill(db, personaId, 'corvane');
    result = `Applied as v1.${top}.` + (chatId ? (ssi ? ' The Halden statement was re-run and the instruction change went to Treasury.' : ' The Halden statement was re-run with it.') : '');
    await db.insert(t.proposals).values({ id: `${p.id}-mike`, personaId: 'mike', kind: 'changed', title: `Match and explain cash breaks improved${learned ? `: ${learned}` : ''}.`, detail: `From a colleague\u2019s correction. Checked against ${r.total} saved answers.`, status: 'info', day: state?.day ?? 0 }).onConflictDoNothing();
  } else if (p.apply === 'w-ts') {
    const [w] = await db.select().from(t.workflows).where(eq(t.workflows.id, 'nda'));
    await db.update(t.workflows).set({ inputs: w.inputs.map((x) => (/eur statement/i.test(x.name) ? { ...x, required: 'Required' } : x)) }).where(eq(t.workflows.id, 'nda'));
    result = 'The EUR statement is now a required input. Tend waits for it, until 07:30, before matching.';
  } else if (p.apply === 'w-tre') {
    await addTreasuryStep(db);
    result = 'Added the Treasury step after your review.';
  } else if (p.apply === 'w-stmt') {
    // The same switch as Prepare ahead in the workflow's Settings, so both say On.
    await db.update(t.workflows).set({ prepareAhead: true }).where(eq(t.workflows.id, 'stmt'));
    result = 'Prepare ahead is on: Tend starts the match as soon as a position file arrives, up to your review.';
  }
  await db.update(t.proposals).set({ status: 'accepted', result }).where(eq(t.proposals.id, id));
  await db.insert(t.events).values({ type: 'proposal_accepted', data: { id, personaId, apply: p.apply } });
  return { result, chatId };
}

/** Suggestions whose Accept turns on Prepare ahead for their workflow. */
const PREPARE_AHEAD = ['w-stmt'];

/** Prepare ahead from a workflow's Settings. Turning it on settles a suggestion to do the same,
 *  so Home and the Improve tab don't keep offering what's already on. */
export async function setPrepareAheadFor(db: Db, personaId: string, workflowId: string, on: boolean) {
  await db.update(t.workflows).set({ prepareAhead: on }).where(eq(t.workflows.id, workflowId));
  if (!on) return;
  await db.update(t.proposals).set({ status: 'accepted', result: 'Already on: you turned on Prepare ahead in Settings.' })
    .where(and(eq(t.proposals.workflowId, workflowId), eq(t.proposals.personaId, personaId), eq(t.proposals.status, 'open'), inArray(t.proposals.apply, PREPARE_AHEAD)));
}

export async function rejectProposal(db: Db, personaId: string, id: string) {
  await db.update(t.proposals).set({ status: 'rejected', result: 'Not applied. Tend won\u2019t suggest it again this week.' }).where(and(eq(t.proposals.id, id), eq(t.proposals.personaId, personaId), eq(t.proposals.status, 'open')));
  await db.insert(t.signals).values({ personaId, type: 'reject', payload: { proposal: id } });
}

export async function answerAsk(db: Db, personaId: string, id: string, answer: string) {
  await db.update(t.proposals).set({ status: 'accepted', result: `Thanks. \u201c${answer}\u201d goes into tonight\u2019s run.` }).where(and(eq(t.proposals.id, id), eq(t.proposals.personaId, personaId)));
  await db.insert(t.signals).values({ personaId, type: 'answer', payload: { proposal: id, answer } });
}

/** Undo an accepted skill change from Things to improve. */
export async function undoProposal(db: Db, personaId: string, id: string) {
  const [p] = await db.select().from(t.proposals).where(and(eq(t.proposals.id, id), eq(t.proposals.personaId, personaId)));
  if (!p || p.apply !== 'skill' || p.status !== 'accepted') return;
  const d = p.diff as { skillId: string; versions: number[] };
  let back = 0;
  for (const v of [...d.versions].reverse()) back = await undoVersion(db, d.skillId, v);
  await db.update(t.proposals).set({ status: 'undone', result: `Undone. Match and explain cash breaks is back to v1.${back}.` }).where(eq(t.proposals.id, id));
}

/** The Treasury step: after review, only when settlement instructions changed. */
export async function addTreasuryStep(db: Db) {
  const steps = await db.select().from(t.workflowSteps).where(eq(t.workflowSteps.workflowId, 'nda')).orderBy(desc(t.workflowSteps.position));
  if (steps.some((s) => /treasury/i.test(s.name))) return;
  const review = steps.find((s) => s.kind === 'you' && /review/i.test(s.name));
  const at = (review?.position ?? 2) + 1;
  for (const s of steps.filter((x) => x.position >= at)) await db.update(t.workflowSteps).set({ position: s.position + 1 }).where(eq(t.workflowSteps.id, s.id));
  await db.insert(t.workflowSteps).values({ workflowId: 'nda', position: at, name: 'Treasury verifies changed settlement instructions', kind: 'tend', description: 'Opens a ServiceNow ticket so Treasury can call the broker back on the number already on file.', whenText: 'Only when settlement instructions changed', produces: 'A ticket for Treasury', gate: false });
}
