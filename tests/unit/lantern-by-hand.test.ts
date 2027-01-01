import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { lanternByHandNote } from '@/lib/stats';
import { logWorkflowLanternOpen } from '@/lib/lantern-log';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const lanterns = async (id: string) => (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id))).filter((m) => m.kind === 'lantern');
const byHand = async () => (await db.select().from(schema.events).where(eq(schema.events.type, 'lantern_open')).orderBy(asc(schema.events.id))).filter((e) => e.data.trigger === 'asked').map((e) => e.data.topic ?? null);
const close = async (c: string) => chat.lanternAct(db, 'sarah', c, (await lanterns(c)).pop()!.id, 'close');

describe('Lantern opened by hand records what was on screen, for Adoption', () => {
  it('first opens and reopens both say what Lantern was opened beside', async () => {
    // The statement's questions, then reopened after the match: now a run's review.
    const c = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    await chat.askLantern(db, 'sarah', c, null);
    await close(c);
    await chat.askLantern(db, 'sarah', c, null);
    await close(c);
    const form = (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, c))).find((m) => m.kind === 'form')!;
    await chat.submitForm(db, 'sarah', c, form.id);
    await chat.askLantern(db, 'sarah', c, null);
    // A single skill's answer, opened then reopened.
    const p = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    await chat.askLantern(db, 'sarah', p, null);
    await close(p);
    await chat.askLantern(db, 'sarah', p, null);
    expect(await byHand()).toEqual(['form', 'form', 'run_state', 'answer', 'answer']);
  });

  it('reopening a stuck run\u2019s Lantern counts as on a stuck run', async () => {
    const c = (await chat.openTask(db, 'sarah', 1, 'in-corv'))!;
    const form = (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, c))).find((m) => m.kind === 'form')!;
    await chat.submitForm(db, 'sarah', c, form.id); // Halden's EUR statement is missing: Lantern opens by itself
    await close(c);
    const before = (await byHand()).length;
    await chat.askLantern(db, 'sarah', c, null);
    expect((await byHand()).slice(before)).toEqual(['stuck']);
  });

  it('the workflow page\u2019s Lantern counts as opened by hand on a workflow page, with no run', async () => {
    const before = (await byHand()).length;
    expect(await logWorkflowLanternOpen(db, 'nda')).toBe(true);
    expect(await logWorkflowLanternOpen(db, 'lic')).toBe(true);
    // A workflow that isn't there (a stale page after a reset elsewhere) saves nothing.
    expect(await logWorkflowLanternOpen(db, 'nope')).toBe(false);
    expect((await byHand()).slice(before)).toEqual(['workflow', 'workflow']);
    const opens = (await db.select().from(schema.events).where(eq(schema.events.type, 'lantern_open'))).filter((e) => e.data.topic === 'workflow');
    // No run, so never a stuck run or part of "got the run through".
    expect(opens.map((e) => [e.runId, e.data.workflowId])).toEqual([[null, 'nda'], [null, 'lic']]);
  });
});

describe('lanternByHandNote', () => {
  it('names each part, most first, and the parts add up', () => {
    expect(lanternByHandNote({})).toBe('');
    expect(lanternByHandNote({ answer: 1, form: 2 })).toBe('2 on the statement\u2019s questions, 1 on a single skill\u2019s answer');
    expect(lanternByHandNote({ run_state: 1, stuck: 1, notice: 1, general: 1 })).toBe('1 on a run\u2019s review, 1 on a stuck run, 1 on a corporate action notice, 1 with nothing running');
    expect(lanternByHandNote({ workflow: 2, run_state: 1 })).toBe('2 on a workflow page, 1 on a run\u2019s review');
    // Opens saved before topics were (or an unknown topic) still count, so the note adds up to the bar.
    expect(lanternByHandNote({ none: 2, form: 1 })).toBe('2 not recorded, 1 on the statement\u2019s questions');
  });
});
