import { and, eq, desc, lte, gte, asc, ne, inArray, getTableColumns } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { countWeek, reviewedRuns, type Week } from './stats';
import { DAYS } from './session';
import { wentLive } from './version-status';

/** Work started from Home that still needs the person (a run, or a single skill's answer): where to pick it up and what it's waiting for. */
export type TaskProgress = { chatId: string; note: string };

/** Today's items for a person. Opened items leave the list, except (with `inProgress`) a run that still needs them, which stays with a way back to its chat. */
export async function tasksFor(db: Db, personaId: string, day: number, autoRun: boolean, opts: { inProgress?: boolean } = {}) {
  const skillRows = await db.select({ id: t.skills.id, name: t.skills.name, liveVersion: t.skills.liveVersion }).from(t.skills);
  const v = skillRows.find((k) => k.id === 'nda')?.liveVersion ?? 3;
  const marks = await db.select().from(t.startedTasks).where(eq(t.startedTasks.personaId, personaId));
  const started = marks.filter((m) => m.state === 'started').map((m) => m.taskId);
  const progress = opts.inProgress ? await unfinishedRuns(db, personaId, started) : new Map<string, TaskProgress>();
  const hidden = new Set(marks.filter((m) => m.state !== 'later' && !progress.has(m.taskId)).map((m) => m.taskId));
  const later = new Set(marks.filter((m) => m.state === 'later').map((m) => m.taskId));
  const rows = await db.select().from(t.tasks).where(and(eq(t.tasks.personaId, personaId), eq(t.tasks.day, day))).orderBy(t.tasks.position);
  const tried = await triedSkills(db, personaId);
  return rows.map((r) => ({ ...r, meta: liveMeta(r.meta, skillRows.find((k) => k.id === r.skillId)), coach: liveCoach(r.coach, skillRows.find((k) => k.id === r.skillId), tried), later: later.has(r.id), progress: progress.get(r.id) ?? null })).filter((r) => {
    if (hidden.has(r.id)) return false;
    if (r.cond === 'auto_run') return autoRun;
    if (r.cond === 'not_auto_run') return !autoRun;
    if (r.cond === 'skill_v5') return v >= 5;
    return true;
  });
}

/**
 * What setup's last screen offers to try: today's statement still on Today for this person.
 * A statement already open comes back with its chat, one Tend matched on its own is to review, and none
 * (done already, or no statement today) means there's nothing to try, so setup doesn't offer it.
 */
export async function statementToTry(db: Db, personaId: string, day: number, autoRun: boolean): Promise<{ taskId: string; chatId: string | null; label: string; workflowId: string } | null> {
  const row = (await tasksFor(db, personaId, day, autoRun, { inProgress: true })).find((r) => r.workflowId === 'nda' && (r.type === 'nda' || r.type === 'ready') && (r.documentId || r.canned));
  if (!row) return null;
  const workflowId = row.workflowId ?? 'nda';
  if (row.progress) return { taskId: row.id, chatId: row.progress.chatId, label: 'Continue this morning\u2019s statement', workflowId };
  return { taskId: row.id, chatId: null, label: row.grp === 'ready' ? 'Review this morning\u2019s match' : 'Try this morning\u2019s statement', workflowId };
}

/**
 * Today's statements for a workflow that a skill matched without a run and that still wait for the person: the matches
 * Tend made on its own (opened or not), and statements she opened by hand and hasn't answered yet. They aren't runs, so
 * the workflow page's runs never show them; this is how its Lantern and "needs you" still point at them.
 * `stepSkills` are the workflow's step skills (a draft reply on the same workflow isn't a match), `runChats` the chats of
 * its runs (an item answered by a run already shows as that run).
 */
export function matchesWaiting(rows: Awaited<ReturnType<typeof tasksFor>>, workflowId: string, stepSkills: string[], runChats: Set<string>) {
  return rows
    .filter((r) => r.workflowId === workflowId && !!r.canned && !!r.skillId && stepSkills.includes(r.skillId))
    .filter((r) => r.grp === 'ready' || (!!r.progress && !runChats.has(r.progress.chatId)))
    .map((r) => {
      const at = /at (\d\d:\d\d)/.exec(r.meta ?? '')?.[1];
      const result = r.grp === 'ready' ? `Tend matched it on its own${at ? ` at ${at}` : ''}: ${r.result ?? 'waiting for your review'}` : (r.progress?.note ?? '').replace(/\.$/, '');
      return { id: r.id, title: r.title, result, chatId: r.progress?.chatId ?? null };
    });
}

/**
 * A Today line that names a skill's version ("Matched at 07:13 with Match and explain cash breaks v1.5") was written for
 * the story's Thursday. Say the version that is live, so Home agrees with the chat it opens.
 */
export function liveMeta(meta: string | null, skill: { name: string; liveVersion: number } | undefined): string | null {
  if (!meta || !skill) return meta;
  return meta.replace(new RegExp(`(${skill.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}) v1\\.\\d+`), `$1 v1.${skill.liveVersion}`);
}

/**
 * The skills a person has had an answer from in the demo: a single skill's answer in any of her chats, or a run of the skill.
 * Seeded history doesn't count (it has an outcome); this is what she did herself.
 */
export async function triedSkills(db: Db, personaId: string): Promise<Set<string>> {
  const cards = await db.select({ payload: t.chatMessages.payload }).from(t.chatMessages).innerJoin(t.chats, eq(t.chats.id, t.chatMessages.chatId))
    .where(and(eq(t.chats.personaId, personaId), eq(t.chatMessages.kind, 'canned')));
  const runRows = await db.select({ skillId: t.runs.skillId, outcome: t.runs.outcome }).from(t.runs).where(eq(t.runs.personaId, personaId));
  const out = new Set<string>();
  for (const c of cards) { const id = (c.payload as { skillId?: string } | null)?.skillId; if (id) out.add(id); }
  for (const r of runRows) if (r.skillId && !r.outcome) out.add(r.skillId);
  return out;
}

/**
 * A Today tip that says she hasn't tried the item's skill ("You haven't tried Match position breaks.") was written for the
 * story's Monday. Once she has had an answer from that skill, drop that sentence and keep the rest of the tip, so Tend
 * doesn't nag her about something she already did.
 */
export function liveCoach(coach: string | null, skill: { id: string; name: string } | undefined, tried: Set<string>): string | null {
  if (!coach || !skill || !tried.has(skill.id)) return coach;
  const lead = new RegExp(`^You haven[\u2019']t tried ${skill.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.\\s*`);
  if (!lead.test(coach)) return coach;
  return coach.replace(lead, '') || null;
}

/** What an unfinished run is waiting for, in the words Today shows under the item. */
export function progressNote(status: string, state: unknown): string {
  const w = (state as { waitingFor?: { kind?: string; step?: string } } | null)?.waitingFor;
  const needs = (state as { needs?: { kind?: string; missing?: string[]; rule?: string } } | null)?.needs;
  if (status === 'waiting' && w?.kind === 'review') return 'Matched. Waiting for your review.';
  if (status === 'waiting' && w?.kind === 'ok') return `Reviewed. Next: ${(w.step ?? 'the next step').toLowerCase()}.`;
  // Held by an input rule, or stopped for a document that isn't in: there's no question to answer, only an input to wait for.
  // The statement's own questions (the ledger account) do wait on her.
  const docs = needs?.kind === 'inputs' ? (needs.missing ?? []).filter((n) => !/ledger/i.test(n)) : [];
  if (status === 'needs_input' && docs.length) {
    const what = `the ${docs.join(' and ')} ${docs.length > 1 ? 'arrive' : 'arrives'}`;
    const then = `Run it again once ${docs.length > 1 ? 'they\u2019re' : 'it\u2019s'} in.`;
    return needs?.rule ? `Held by an input rule until ${what}. ${then}` : `Stopped until ${what}. ${then}`;
  }
  if (status === 'needs_input') return 'Started. Tend needs an answer from you to carry on.';
  return 'Started. Open the chat to see where it is.';
}

/** What a single skill's answer, opened from Home and not answered yet, is waiting for. */
export function answerNote(skillId: string | undefined): string {
  if (skillId === 'nda' || skillId === 'markup') return 'Matched. Waiting for your review.';
  if (skillId === 'reply' || skillId === 'email') return 'Drafted. Waiting for your OK.';
  return 'Answered. Waiting for your OK.';
}

/** The latest run for each started task, when it hasn't finished, with the chat it lives in. */
export async function unfinishedRuns(db: Db, personaId: string, taskIds: string[]) {
  const out = new Map<string, TaskProgress>();
  if (!taskIds.length) return out;
  const runRows = await db.select({ id: t.runs.id, taskId: t.runs.taskId, status: t.runs.status, state: t.runs.state }).from(t.runs).where(and(eq(t.runs.personaId, personaId), inArray(t.runs.taskId, taskIds))).orderBy(desc(t.runs.id));
  const chatRows = await db.select({ id: t.chats.id, runId: t.chats.runId }).from(t.chats).where(eq(t.chats.personaId, personaId));
  const seen = new Set<string>();
  for (const r of runRows) {
    if (!r.taskId || seen.has(r.taskId)) continue;
    seen.add(r.taskId);
    if (r.status === 'done' || r.status === 'failed') continue;
    const chat = chatRows.find((c) => c.runId === r.id);
    if (chat) out.set(r.taskId, { chatId: chat.id, note: progressNote(r.status, r.state) });
  }
  // A task opened in a chat that has no run for it yet (a corporate action notice waiting for a skill, or forked and not matched)
  // still needs the person: find its chat by the task's document.
  const rest = taskIds.filter((id) => !seen.has(id));
  if (!rest.length) return out;
  // A task a single skill answered (a match Tend made on its own, a position file, a draft) has no run: it still needs the
  // person until they accept the answer or say it's not right.
  const answers = await db.select({ chatId: t.chatMessages.chatId, payload: t.chatMessages.payload }).from(t.chatMessages).innerJoin(t.chats, eq(t.chats.id, t.chatMessages.chatId))
    .where(and(eq(t.chats.personaId, personaId), eq(t.chatMessages.kind, 'canned'))).orderBy(desc(t.chatMessages.id));
  const answered = new Set<string>();
  for (const a of answers) {
    const p = a.payload as { taskId?: string; skillId?: string; ok?: boolean; wrong?: boolean };
    if (!p.taskId || !rest.includes(p.taskId) || answered.has(p.taskId)) continue;
    answered.add(p.taskId);
    if (!p.ok && !p.wrong) out.set(p.taskId, { chatId: a.chatId, note: answerNote(p.skillId) });
  }
  const taskRows = (await db.select({ id: t.tasks.id, documentId: t.tasks.documentId }).from(t.tasks).where(and(eq(t.tasks.personaId, personaId), inArray(t.tasks.id, rest)))).filter((r) => !!r.documentId);
  if (!taskRows.length) return out;
  const docChats = await db.select({ id: t.chats.id, documentId: t.chats.documentId, runId: t.chats.runId }).from(t.chats).where(and(eq(t.chats.personaId, personaId), inArray(t.chats.documentId, taskRows.map((r) => r.documentId!)))).orderBy(desc(t.chats.createdAt));
  for (const task of taskRows) {
    if (out.has(task.id)) continue;
    const chat = docChats.find((c) => c.documentId === task.documentId);
    if (!chat) continue;
    if (chat.runId) {
      const [r] = await db.select({ status: t.runs.status, state: t.runs.state }).from(t.runs).where(eq(t.runs.id, chat.runId));
      if (r && r.status !== 'done' && r.status !== 'failed') out.set(task.id, { chatId: chat.id, note: progressNote(r.status, r.state) });
      continue;
    }
    const kinds = await db.select({ kind: t.chatMessages.kind }).from(t.chatMessages).where(eq(t.chatMessages.chatId, chat.id));
    if (!kinds.some((m) => m.kind === 'forked' || m.kind === 'wrongskill')) continue;
    // The skill may have been forked from New skill rather than this chat: go by whether it exists.
    const ready = (await db.select({ id: t.skills.id }).from(t.skills).where(eq(t.skills.id, 'license'))).length > 0;
    out.set(task.id, { chatId: chat.id, note: ready ? 'Skill ready. Next: match it in the chat.' : 'Started. No skill for this yet: the chat can fork one.' });
  }
  return out;
}

export async function workflowNames(db: Db) {
  const rows = await db.select({ id: t.workflows.id, name: t.workflows.name }).from(t.workflows);
  return Object.fromEntries(rows.map((r) => [r.id, r.name]));
}

export async function skillNames(db: Db) {
  const rows = await db.select({ id: t.skills.id, name: t.skills.name }).from(t.skills);
  return Object.fromEntries(rows.map((r) => [r.id, r.name]));
}

export async function openProposals(db: Db, personaId: string, day: number) {
  return db.select().from(t.proposals).where(and(eq(t.proposals.personaId, personaId), lte(t.proposals.day, day), ne(t.proposals.status, 'archived'))).orderBy(desc(t.proposals.createdAt));
}

export async function recentChats(db: Db, personaId: string) {
  return db.select().from(t.chats).where(eq(t.chats.personaId, personaId)).orderBy(desc(t.chats.createdAt)).limit(12);
}

/** This week's reviewed runs and accepted answers for a person, for the Home numbers, coverage and skill statuses. */
export async function weekFor(db: Db, personaId: string): Promise<Week> {
  const rows = await db.select({ id: t.runs.id, workflowId: t.runs.workflowId, skillId: t.runs.skillId, documentId: t.runs.documentId }).from(t.runs).where(and(eq(t.runs.personaId, personaId), gte(t.runs.day, 0)));
  // Only runs she reviewed: one started and left on its questions hasn't done anything with Tend yet.
  const sigs = rows.length ? await db.select({ runId: t.signals.runId, type: t.signals.type }).from(t.signals).where(inArray(t.signals.runId, rows.map((r) => r.id))) : [];
  // Single skills' answers aren't runs: the ones she accepted count too (chats are this week's; Reset clears them).
  const answers = await db.select({ payload: t.chatMessages.payload }).from(t.chatMessages).where(and(eq(t.chatMessages.personaId, personaId), eq(t.chatMessages.kind, 'canned')));
  return countWeek(reviewedRuns(rows, sigs), answers.map((a) => a.payload));
}

/** Workflows with their steps, runs and first skill, in seed order. */
export async function workflowsWithSteps(db: Db, ownerId?: string) {
  const ws = await db.select().from(t.workflows).where(ownerId ? eq(t.workflows.ownerId, ownerId) : undefined);
  const steps = await db.select().from(t.workflowSteps).orderBy(asc(t.workflowSteps.position));
  const runRows = await db.select({ workflowId: t.runs.workflowId, outcome: t.runs.outcome }).from(t.runs);
  return ws.map((w) => {
    const st = steps.filter((s) => s.workflowId === w.id);
    return { ...w, steps: st, firstSkill: st.find((s) => s.kind === 'skill')?.skillId ?? null, outcomes: runRows.filter((r) => r.workflowId === w.id).map((r) => r.outcome) };
  });
}

export async function allSkills(db: Db) {
  const rows = await db.select().from(t.skills);
  const versions = await db.select({ skillId: t.skillVersions.skillId, whenLabel: t.skillVersions.whenLabel, status: t.skillVersions.status }).from(t.skillVersions);
  // A version learned this week carries a demo day as its label (Monday to Thursday), and counts once it went live:
  // a suggestion she hasn't accepted (or said Not now to) isn't learned.
  const learned = (id: string) => versions.filter((v) => v.skillId === id && wentLive(v.status) && DAYS.includes(v.whenLabel ?? '')).length;
  return rows.map((s) => ({ ...s, learnedThisWeek: learned(s.id) }));
}

/** Colleagues helped by Sarah's fixes: her accepted fix to the cash skill (v1.4 and later) reaches 3 people. */
export async function helpedBy(db: Db, personaId: string) {
  if (personaId !== 'sarah') return 0;
  const [nda] = await db.select({ v: t.skills.liveVersion }).from(t.skills).where(eq(t.skills.id, 'nda'));
  return (nda?.v ?? 3) >= 4 ? 3 : 0;
}

export type RunSummary = { inputs?: [number, number, string?]; result?: string; why?: string; dur?: string; steps?: string[]; cat?: string | null };

/** Everything the workflow page shows, for one workflow. */
export async function workflowDetail(db: Db, id: string, personaId: string, day: number) {
  const [w] = await db.select().from(t.workflows).where(eq(t.workflows.id, id));
  if (!w) return null;
  const steps = await db.select().from(t.workflowSteps).where(eq(t.workflowSteps.workflowId, id)).orderBy(asc(t.workflowSteps.position));
  const skillIds = steps.map((s) => s.skillId).filter((x): x is string => !!x);
  const skillRows = await db.select({ id: t.skills.id, name: t.skills.name, liveVersion: t.skills.liveVersion }).from(t.skills);
  // Your own runs: the page is yours, and a colleague's runs would show here with no way to open them (and push your
  // history out of Recent runs).
  const runRows = await db.select().from(t.runs).where(and(eq(t.runs.workflowId, id), eq(t.runs.personaId, personaId)));
  // Newest first: this week's runs (by id, newest first), then the history from before the demo (seeded newest first).
  const runs = [...runRows.filter((r) => (r.day ?? -1) >= 0).sort((a, b) => b.id - a.id), ...runRows.filter((r) => (r.day ?? -1) < 0).sort((a, b) => a.id - b.id)];
  const prefs = await db.select().from(t.workflowPrefs).where(and(eq(t.workflowPrefs.workflowId, id), eq(t.workflowPrefs.personaId, personaId))).orderBy(asc(t.workflowPrefs.id));
  const facts = (await db.select().from(t.twinFacts).where(and(eq(t.twinFacts.personaId, personaId), eq(t.twinFacts.section, 'skill'))).orderBy(asc(t.twinFacts.id))).filter((f) => f.skillId && skillIds.includes(f.skillId));
  const props = (await db.select().from(t.proposals).where(and(eq(t.proposals.workflowId, id), eq(t.proposals.personaId, personaId), lte(t.proposals.day, day)))).filter((p) => ['add_step', 'input_change', 'workflow_change', 'skill_change'].includes(p.kind));
  // Only the owner changes a workflow's steps and settings (`ownWorkflow` in actions.ts); a colleague who runs it reads them.
  const [owner] = w.ownerId ? await db.select({ first: t.personas.first }).from(t.personas).where(eq(t.personas.id, w.ownerId)) : [];
  const own = !w.ownerId || w.ownerId === personaId;
  return { w, steps, skills: Object.fromEntries(skillRows.map((s) => [s.id, s])), runs, prefs, facts, props, own, ownerFirst: owner?.first ?? null };
}

/** Every document column except the uploaded file itself, for lists that don't need the bytes. */
export const docMeta = Object.fromEntries(Object.entries(getTableColumns(t.documents)).filter(([k]) => k !== 'fileData')) as Omit<ReturnType<typeof getTableColumns<typeof t.documents>>, 'fileData'>;

/** What the composer offers: the person's workflows (first), their skills, and the sample documents. */
export async function composerData(db: Db, personaId: string, toolkit: string[]) {
  let ws = await workflowsWithSteps(db, personaId);
  if (!ws.length) ws = (await workflowsWithSteps(db)).filter((w) => w.ownerId === 'sarah').slice(0, 2);
  const all = await db.select().from(t.skills);
  const skills = all.filter((s) => toolkit.includes(s.id));
  const exists = new Set(all.map((s) => s.id));
  const docs = await db.select(docMeta).from(t.documents).orderBy(asc(t.documents.id));
  const order = ['larkspur', 'corvane', 'license'];
  const uploads = docs.filter((d) => d.personaId === personaId).reverse().slice(0, 5);
  return {
    // The steps Tend does with a skill, for the @ picker and the chat model. A step with no skill, or naming one not made
    // yet (the corporate action's match before the fork), says so: a run stops there, so neither may promise it runs.
    workflows: ws.map((w) => {
      const done = w.steps.filter((s) => s.kind === 'skill' || s.kind === 'gap').map((s) => ({ name: s.name, ok: s.kind === 'skill' && !!s.skillId && exists.has(s.skillId) }));
      return { id: w.id, name: w.name, steps: done.map((s) => (s.ok ? s.name : `${s.name} (no skill yet)`)), gap: done.some((s) => !s.ok) };
    }),
    skills: toolkit.map((id) => skills.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s).map((s) => ({ id: s.id, name: s.name, description: s.description })),
    documents: [...uploads, ...docs.filter((d) => order.includes(d.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))].map((d) => ({ id: d.id, fileName: d.fileName, vendorKind: d.vendorKind, kind: d.kind, uploaded: !!d.personaId })),
  };
}
