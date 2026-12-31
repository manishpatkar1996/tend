import { and, eq, lte } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { demoState, proposals, twins, workflows, workflowSteps } from '@/db/schema';

/** Most pieces of added work setup keeps (the setup screen stops at the same number). */
export const MAX_ADDED = 5;

const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * The work typed in on setup's "Your work" that is really new: not already one of her workflows,
 * not typed twice, at most five. Going back to setup after finishing it, or typing in a workflow
 * Tend already found, used to add a second workflow of the same name.
 */
export function newWork(added: string[], existing: string[]): string[] {
  const seen = new Set(existing.map(key));
  const out: string[] = [];
  for (const name of added) {
    const k = key(name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(name.trim().slice(0, 80));
    if (out.length >= MAX_ADDED) break;
  }
  return out;
}

/**
 * Work Tend already spotted for this person by this demo day (open "new workflow" suggestions, like Settlement instruction
 * changes). Setup shows it as spotted rather than adding a second, empty workflow of the same name when she types it in.
 */
export async function spottedWork(db: Db, personaId: string, day: number): Promise<{ id: string; name: string }[]> {
  const rows = await db.select({ id: proposals.id, apply: proposals.apply, title: proposals.title }).from(proposals)
    .where(and(eq(proposals.personaId, personaId), eq(proposals.kind, 'new_workflow'), eq(proposals.status, 'open'), lte(proposals.day, day)));
  return rows.map((r) => ({ id: r.apply ?? r.id, name: r.title }));
}

/** Finish setup: drop workflows that aren't theirs, add the new work they named (not work Tend already spotted), mark the twin as set up. */
export async function saveSetup(db: Db, personaId: string, o: { notMine: string[]; added: string[] }) {
  for (const id of o.notMine) await db.update(workflows).set({ ownerId: null }).where(and(eq(workflows.id, id), eq(workflows.ownerId, personaId)));
  const mine = await db.select({ name: workflows.name }).from(workflows).where(eq(workflows.ownerId, personaId));
  const [st] = await db.select({ day: demoState.day }).from(demoState).where(eq(demoState.id, 1));
  const spotted = await spottedWork(db, personaId, st?.day ?? 0);
  for (const name of newWork(o.added, [...mine.map((w) => w.name), ...spotted.map((w) => w.name)])) {
    const id = 'cw-' + crypto.randomUUID().slice(0, 8);
    await db.insert(workflows).values({ id, ownerId: personaId, name, description: 'Added by you. Tend will learn its steps as you work', perLabel: 'Added by you', isNew: true });
    await db.insert(workflowSteps).values([{ workflowId: id, position: 0, name: 'Steps to work out with you', kind: 'gap', skillId: null, description: 'No skill yet', gate: false }]);
  }
  await db.update(twins).set({ onboarded: true }).where(eq(twins.personaId, personaId));
}
