import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { tasksFor, matchesWaiting, liveMeta } from '@/lib/queries';

let db: Db;
let stepSkills: string[];
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
  stepSkills = (await db.select().from(schema.workflowSteps).where(eq(schema.workflowSteps.workflowId, 'nda'))).map((s) => s.skillId).filter((x): x is string => !!x);
});
const lastCanned = async (id: string) => (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id))).filter((m) => m.kind === 'canned').pop()!;

describe('the workflow page sees the matches waiting on Today', () => {
  it('Thursday with On its own: both matches Tend made wait for her until she answers them', async () => {
    const waiting = async () => matchesWaiting(await tasksFor(db, 'sarah', 3, true, { inProgress: true }), 'nda', stepSkills, new Set());
    expect(await waiting()).toEqual([
      { id: 'rd-kes-thu', title: 'Northbridge Custody: Fund A cash statement', result: 'Tend matched it on its own at 07:13: 11 matched, 1 explained', chatId: null },
      { id: 'rd-sab', title: 'Halden Prime: Fund A cash statement', result: 'Tend matched it on its own at 07:06: Nothing to clear', chatId: null },
    ]);
    // Other workflows don't see them; the 2 December nudge (a draft on no workflow) never counts.
    expect(matchesWaiting(await tasksFor(db, 'sarah', 3, true, { inProgress: true }), 'stmt', ['markup'], new Set())).toEqual([]);
    // Opened and left, it still waits, now with its chat.
    const id = (await chat.openTask(db, 'sarah', 3, 'rd-sab'))!;
    expect((await waiting()).find((a) => a.id === 'rd-sab')?.chatId).toBe(id);
    // Accepted, it no longer does.
    await chat.acceptCanned(db, 'sarah', id, (await lastCanned(id)).id);
    expect((await waiting()).map((a) => a.id)).toEqual(['rd-kes-thu']);
  });

  it('Thursday by hand: a statement waits once she has opened it and not answered it', async () => {
    const waiting = async () => matchesWaiting(await tasksFor(db, 'sarah', 3, false, { inProgress: true }), 'nda', stepSkills, new Set());
    expect(await waiting()).toEqual([]);
    const id = (await chat.openTask(db, 'sarah', 3, 'in-kes-thu'))!;
    expect(await waiting()).toEqual([{ id: 'in-kes-thu', title: 'Northbridge Custody: Fund A cash statement', result: 'Matched. Waiting for your review', chatId: id }]);
    // An item a run answers already shows as that run.
    expect(matchesWaiting(await tasksFor(db, 'sarah', 3, false, { inProgress: true }), 'nda', stepSkills, new Set([id]))).toEqual([]);
  });

  it('Today names the skill version that is live, not the story’s Thursday version', async () => {
    const meta = async () => (await tasksFor(db, 'sarah', 3, true)).find((r) => r.id === 'rd-kes-thu')?.meta;
    expect(await meta()).toBe('Matched at 07:13 with Match and explain cash breaks v1.3');
    await db.update(schema.skills).set({ liveVersion: 5 }).where(eq(schema.skills.id, 'nda'));
    expect(await meta()).toBe('Matched at 07:13 with Match and explain cash breaks v1.5');
    expect(liveMeta('07:05. 12 lines to match', { name: 'Match and explain cash breaks', liveVersion: 5 })).toBe('07:05. 12 lines to match');
    expect(liveMeta(null, undefined)).toBeNull();
  });
});
