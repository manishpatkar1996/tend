import { and, eq, desc, lte } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';

export async function tasksFor(db: Db, personaId: string, day: number, autoRun: boolean) {
  const [nda] = await db.select().from(t.skills).where(eq(t.skills.id, 'nda'));
  const v = nda?.liveVersion ?? 3;
  const started = new Set((await db.select().from(t.startedTasks).where(eq(t.startedTasks.personaId, personaId))).map((s) => s.taskId));
  const rows = await db.select().from(t.tasks).where(and(eq(t.tasks.personaId, personaId), eq(t.tasks.day, day))).orderBy(t.tasks.position);
  return rows.filter((r) => {
    if (started.has(r.id)) return false;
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
  return db.select().from(t.proposals).where(and(eq(t.proposals.personaId, personaId), lte(t.proposals.day, day))).orderBy(desc(t.proposals.createdAt));
}

export async function recentChats(db: Db, personaId: string) {
  return db.select().from(t.chats).where(eq(t.chats.personaId, personaId)).orderBy(desc(t.chats.createdAt)).limit(12);
}
