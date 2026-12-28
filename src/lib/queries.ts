import { and, eq, desc, lte, gte, asc, ne, getTableColumns } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import type { Week } from './stats';
import { DAYS } from './session';

export async function tasksFor(db: Db, personaId: string, day: number, autoRun: boolean) {
  const [nda] = await db.select().from(t.skills).where(eq(t.skills.id, 'nda'));
  const v = nda?.liveVersion ?? 3;
  const marks = await db.select().from(t.startedTasks).where(eq(t.startedTasks.personaId, personaId));
  const hidden = new Set(marks.filter((m) => m.state !== 'later').map((m) => m.taskId));
  const later = new Set(marks.filter((m) => m.state === 'later').map((m) => m.taskId));
  const rows = await db.select().from(t.tasks).where(and(eq(t.tasks.personaId, personaId), eq(t.tasks.day, day))).orderBy(t.tasks.position);
  return rows.map((r) => ({ ...r, later: later.has(r.id) })).filter((r) => {
    if (hidden.has(r.id)) return false;
    if (r.cond === 'auto_run') return autoRun;
    if (r.cond === 'not_auto_run') return !autoRun;
    if (r.cond === 'skill_v5') return v >= 5;
    return true;
  });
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

/** This week's runs for a person, for the Home numbers and skill statuses. */
export async function weekFor(db: Db, personaId: string): Promise<Week> {
  const rows = await db.select({ workflowId: t.runs.workflowId, skillId: t.runs.skillId, documentId: t.runs.documentId }).from(t.runs).where(and(eq(t.runs.personaId, personaId), gte(t.runs.day, 0)));
  const skillRuns: Record<string, number> = {};
  for (const r of rows) if (!r.workflowId && r.skillId) skillRuns[r.skillId] = (skillRuns[r.skillId] || 0) + 1;
  return { statementRuns: rows.filter((r) => r.workflowId === 'nda' && r.documentId !== 'license').length, skillRuns };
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
  // A version learned this week carries a demo day as its label (Monday to Thursday).
  const learned = (id: string) => versions.filter((v) => v.skillId === id && v.status !== 'undone' && DAYS.includes(v.whenLabel ?? '')).length;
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
  const runRows = await db.select().from(t.runs).where(eq(t.runs.workflowId, id));
  // Newest first: this week's runs (by id, newest first), then the history from before the demo (seeded newest first).
  const runs = [...runRows.filter((r) => (r.day ?? -1) >= 0).sort((a, b) => b.id - a.id), ...runRows.filter((r) => (r.day ?? -1) < 0).sort((a, b) => a.id - b.id)];
  const prefs = await db.select().from(t.workflowPrefs).where(and(eq(t.workflowPrefs.workflowId, id), eq(t.workflowPrefs.personaId, personaId))).orderBy(asc(t.workflowPrefs.id));
  const facts = (await db.select().from(t.twinFacts).where(and(eq(t.twinFacts.personaId, personaId), eq(t.twinFacts.section, 'skill'))).orderBy(asc(t.twinFacts.id))).filter((f) => f.skillId && skillIds.includes(f.skillId));
  const props = (await db.select().from(t.proposals).where(and(eq(t.proposals.workflowId, id), eq(t.proposals.personaId, personaId), lte(t.proposals.day, day)))).filter((p) => ['add_step', 'input_change', 'workflow_change', 'skill_change'].includes(p.kind));
  return { w, steps, skills: Object.fromEntries(skillRows.map((s) => [s.id, s])), runs, prefs, facts, props };
}

/** Every document column except the uploaded file itself, for lists that don't need the bytes. */
export const docMeta = Object.fromEntries(Object.entries(getTableColumns(t.documents)).filter(([k]) => k !== 'fileData')) as Omit<ReturnType<typeof getTableColumns<typeof t.documents>>, 'fileData'>;

/** What the composer offers: the person's workflows (first), their skills, and the sample documents. */
export async function composerData(db: Db, personaId: string, toolkit: string[]) {
  let ws = await workflowsWithSteps(db, personaId);
  if (!ws.length) ws = (await workflowsWithSteps(db)).filter((w) => w.ownerId === 'sarah').slice(0, 2);
  const skills = (await db.select().from(t.skills)).filter((s) => toolkit.includes(s.id));
  const docs = await db.select(docMeta).from(t.documents).orderBy(asc(t.documents.id));
  const order = ['larkspur', 'corvane', 'license'];
  const uploads = docs.filter((d) => d.personaId === personaId).reverse().slice(0, 5);
  return {
    workflows: ws.map((w) => ({ id: w.id, name: w.name, steps: w.steps.filter((s) => s.kind === 'skill').map((s) => s.name) })),
    skills: toolkit.map((id) => skills.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s).map((s) => ({ id: s.id, name: s.name, description: s.description })),
    documents: [...uploads, ...docs.filter((d) => order.includes(d.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))].map((d) => ({ id: d.id, fileName: d.fileName, vendorKind: d.vendorKind, kind: d.kind, uploaded: !!d.personaId })),
  };
}
