import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { twins, workflows, workflowSteps } from '@/db/schema';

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

/** Finish setup: drop workflows that aren't theirs, add the new work they named, mark the twin as set up. */
export async function saveSetup(db: Db, personaId: string, o: { notMine: string[]; added: string[] }) {
  for (const id of o.notMine) await db.update(workflows).set({ ownerId: null }).where(and(eq(workflows.id, id), eq(workflows.ownerId, personaId)));
  const mine = await db.select({ name: workflows.name }).from(workflows).where(eq(workflows.ownerId, personaId));
  for (const name of newWork(o.added, mine.map((w) => w.name))) {
    const id = 'cw-' + crypto.randomUUID().slice(0, 8);
    await db.insert(workflows).values({ id, ownerId: personaId, name, description: 'Added by you. Tend will learn its steps as you work', perLabel: 'Added by you', isNew: true });
    await db.insert(workflowSteps).values([{ workflowId: id, position: 0, name: 'Steps to work out with you', kind: 'gap', skillId: null, description: 'No skill yet', gate: false }]);
  }
  await db.update(twins).set({ onboarded: true }).where(eq(twins.personaId, personaId));
}
