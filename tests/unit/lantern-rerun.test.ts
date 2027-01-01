import { describe, it, expect, beforeEach } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';

let db: Db;
// A fresh database each test: a re-run finds the chat by its document, so one Halden chat per database.
beforeEach(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
type Lan = { runId?: number | null; trigger?: string; topic?: string; happened: string; todo: { label: string }[]; dismissed?: boolean };
const lanterns = async (id: string) => (await msgs(id)).filter((m) => m.kind === 'lantern');
const runOf = async (id: string) => (await db.select().from(schema.chats).where(eq(schema.chats.id, id)))[0].runId!;

/** Monday's Halden statement, matched with the EUR statement missing (Lantern opens as stuck), accepted and drafted. */
async function haldenMonday() {
  const c = await chat.startChat(db, 'sarah', 0, { documentId: 'corvane', text: 'Check this' });
  await chat.submitForm(db, 'sarah', c, (await msgs(c)).find((m) => m.kind === 'form')!.id);
  await chat.acceptReview(db, 'sarah', c, (await msgs(c)).find((m) => m.kind === 'review')!.id);
  await chat.emailVendor(db, 'sarah', c);
  return c;
}

describe('Lantern after a re-run in the same chat (Wednesday: Halden re-run with the accepted fix)', () => {
  it('opened by hand, it speaks for the re-run waiting for review, not Monday\u2019s stuck run', async () => {
    const c = await haldenMonday();
    const monday = await runOf(c);
    const stuck = (await lanterns(c))[0];
    expect((stuck.payload as Lan).trigger).toBe('missing_input');
    await chat.lanternAct(db, 'sarah', c, stuck.id, 'close');

    await chat.rerunWithLiveSkill(db, 'sarah', 'corvane');
    const rerun = await runOf(c);
    expect(rerun).not.toBe(monday);

    await chat.askLantern(db, 'sarah', c, null);
    const ls = await lanterns(c);
    const open = ls.filter((l) => !(l.payload as Lan).dismissed);
    expect(open).toHaveLength(1);
    const l = open[0].payload as Lan;
    expect(l.runId).toBe(rerun);
    expect(l.topic).toBe('run_state');
    expect(l.happened).toBe('Tend has matched it. It\u2019s waiting for your review.');
    expect(l.todo.map((x) => x.label)).toEqual(['Go to the review', 'Ask Tend about this run', 'See the workflow']);
    expect(l.todo.map((x) => x.label)).not.toContain('Draft a query asking for the EUR statement');

    // Its Ask reads the re-run, and Adoption counts the open beside the run's review.
    await chat.lanternAct(db, 'sarah', c, open[0].id, 'ask');
    expect(((await msgs(c)).pop()!.payload as { text: string }).text).toMatch(/^The run checked 12 things/);
    const opens = (await db.select().from(schema.events).where(eq(schema.events.type, 'lantern_open'))).map((e) => e.data as { topic?: string; chatId?: string }).filter((d) => d.chatId === c);
    expect(opens.at(-1)?.topic).toBe('run_state');

    // Closed and reopened, the same panel comes back (it's about the chat's run now).
    await chat.lanternAct(db, 'sarah', c, open[0].id, 'close');
    await chat.askLantern(db, 'sarah', c, null);
    expect((await lanterns(c)).filter((x) => !(x.payload as Lan).dismissed).map((x) => x.id)).toEqual([open[0].id]);
  });

  it('a stuck Lantern left open is closed by the re-run', async () => {
    const c = await haldenMonday();
    expect((await lanterns(c)).some((l) => !(l.payload as Lan).dismissed)).toBe(true);
    await chat.rerunWithLiveSkill(db, 'sarah', 'corvane');
    expect((await lanterns(c)).every((l) => (l.payload as Lan).dismissed)).toBe(true);
  });

  it('before any re-run, opening by hand still reopens the stuck Lantern', async () => {
    const c = await haldenMonday();
    const stuck = (await lanterns(c))[0];
    await chat.lanternAct(db, 'sarah', c, stuck.id, 'close');
    await chat.askLantern(db, 'sarah', c, null);
    const ls = await lanterns(c);
    expect(ls).toHaveLength(1);
    expect((ls[0].payload as Lan).dismissed).toBe(false);
    expect((ls[0].payload as Lan).trigger).toBe('missing_input');
  });

  it('lanternForOldRun: only a Lantern tied to another run of the chat', () => {
    expect(chat.lanternForOldRun({ runId: 9 }, 10)).toBe(true);
    expect(chat.lanternForOldRun({ runId: 10 }, 10)).toBe(false);
    expect(chat.lanternForOldRun({ runId: null }, 10)).toBe(false);
    expect(chat.lanternForOldRun({}, 10)).toBe(false);
    expect(chat.lanternForOldRun({ runId: 9 }, null)).toBe(false);
  });
});
