// "Use @ to run a skill on one item" (lesson 2) is done when she picks a workflow or skill herself, not when she opens a Home
// item that a single skill answers. Until run 97 any chat with a skill and no document counted, so opening Monday's position
// file or Priya's question, or setup's "Try this morning's statement" on Thursday, marked it done and Home moved past it.
import { describe, it, expect, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { ranOneHerself } from '@/lib/lesson-signals';
import { doneLessons, type LessonSignals } from '@/lib/lessons';

let db: Db;
beforeEach(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const base: LessonSignals = { day: 0, reviewed: false, asked: false, usedAt: false, lastChat: null, corrected: false, improvementOpen: false, improvementAccepted: false, forked: false, prepareAhead: false, autoRun: false };

describe('the "Use @" lesson signal', () => {
  it('nothing done: not done', async () => {
    expect(await ranOneHerself(db, 'sarah')).toBe(false);
  });

  it('opening Monday\u2019s position file and Priya\u2019s question from Home, and the answer\u2019s next step, is not using @', async () => {
    const pos = await chat.openTask(db, 'sarah', 0, 'in-bw');
    expect(pos).toBeTruthy();
    expect(await chat.openTask(db, 'sarah', 0, 'msg-priya')).toBeTruthy();
    const [c] = await db.select().from(schema.chats).where(eq(schema.chats.id, pos!));
    expect(c.skillId).toBe('markup'); // the old signal: a chat with a skill and no document
    expect(await ranOneHerself(db, 'sarah')).toBe(false);
    expect(doneLessons({ ...base, usedAt: await ranOneHerself(db, 'sarah') }).has(2)).toBe(false);
  });

  it('Thursday: the statement setup offers to try, opened from Home, is not using @', async () => {
    expect(await chat.openTask(db, 'sarah', 3, 'in-sab')).toBeTruthy();
    expect(await ranOneHerself(db, 'sarah')).toBe(false);
  });

  it('a skill picked with @ from Home, or a workflow picked in an open chat, is', async () => {
    await chat.startChat(db, 'sarah', 0, { text: 'Is the Fund A statement in?', skillId: 'markup' });
    expect(await ranOneHerself(db, 'sarah')).toBe(true);
    expect(await ranOneHerself(db, 'mike')).toBe(false);
    const id = await chat.openTask(db, 'mike', 0, (await db.select().from(schema.tasks)).find((t) => t.personaId === 'mike' && t.day === 0 && t.skillId && !t.documentId)!.id);
    await chat.sendInChat(db, 'mike', 0, id!, { workflowId: 'nda' });
    expect(await ranOneHerself(db, 'mike')).toBe(true);
  });

  it('a question with nothing picked is not', async () => {
    await chat.startChat(db, 'sarah', 0, { text: 'What can Tend do for cash breaks?' });
    expect(await ranOneHerself(db, 'sarah')).toBe(false);
  });
});
