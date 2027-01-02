// "How do I match this?" asked in a chat that has the work in front of her. Until run 94 every such question hit Lantern's
// run topic ("type @ to pick a workflow or press + to attach a statement", Go to Home): in the Larch notice chat before the
// fork (a run would stop at once), after it (@ asks for the notice again), beside the statement's questions, a review or a
// single skill's answer. Lantern took the question, so the model stayed silent: her "how do I start?" sent her away.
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
beforeEach(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
type Lan = { topic: string; about?: string; trigger: string; happened: string; todo: { label: string; action?: string; href?: string }[]; dismissed?: boolean };
const lanternMsg = async (id: string) => (await msgs(id)).filter((m) => m.kind === 'lantern').pop()!;
const lantern = async (id: string) => (await lanternMsg(id)).payload as Lan;
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const labels = (l: Lan) => l.todo.map((x) => x.label);
const opens = async () => (await db.select().from(schema.events).where(eq(schema.events.type, 'lantern_open'))).map((e) => e.data as { trigger: string; topic: string });

describe('a how-to about running work, asked where the work is', () => {
  it('the Larch notice: the fork before it, Match after it, the review once matched, and it follows each step', async () => {
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    await chat.sendInChat(db, 'sarah', 2, id, { text: 'How do I match the Larch split?' });
    let l = await lantern(id);
    expect(l.trigger).toBe('how_to');
    expect(l.topic).toBe('run'); // still counted as a Running work question on Adoption
    expect(l.about).toBe('notice');
    expect(l.happened).toMatch(/^You asked how to run this\. This is a corporate action notice, and no skill matches corporate actions yet/);
    expect(labels(l)).toEqual(['Fork a corporate action skill', 'See the workflow']);
    expect(l.happened).not.toMatch(/type @/);
    expect((await opens()).pop()).toMatchObject({ trigger: 'how_to', topic: 'run' });

    // Pressing Fork from this Lantern: it follows the notice, as a Lantern opened by hand does.
    await chat.lanternAct(db, 'sarah', id, (await lanternMsg(id)).id, 'fork', 2);
    l = await lantern(id);
    expect(l.topic).toBe('run');
    expect(l.about).toBe('notice');
    expect(labels(l)).toEqual(['Match the corporate action', 'See the workflow']);

    await chat.checkCreditNote(db, 'sarah', 2, id);
    l = await lantern(id);
    expect(l.topic).toBe('run');
    expect(l.about).toBe('run_state');
    expect(l.happened).toBe('Tend has matched it. It\u2019s waiting for your review.');
    expect(labels(l)[0]).toBe('Go to the review');
  });

  it('after the fork from the chat\u2019s own card, a fresh question offers Match', async () => {
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    await chat.forkCreditNote(db, 'sarah', 2, id, (await last(id, 'wrongskill')).id);
    await chat.sendInChat(db, 'sarah', 2, id, { text: 'How do I run this?' });
    expect(labels(await lantern(id))).toEqual(['Match the corporate action', 'See the workflow']);
  });

  it('the statement\u2019s questions: go to them, then the run once she presses Match the statement', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'How do I start?' });
    let l = await lantern(id);
    expect(l.about).toBe('form');
    expect(l.happened).toMatch(/^You asked how to run this\. Tend read .* Nothing has been matched yet/);
    expect(labels(l)[0]).toBe('Go to the questions');
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    l = await lantern(id);
    expect(l.topic).toBe('run');
    expect(l.about).toBe('run_state');
    expect(labels(l)[0]).toBe('Go to the review');
  });

  it('a single skill\u2019s answer: go to it, then it follows Accept, and Ask speaks about the answer', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'How do I run this?' });
    let l = await lantern(id);
    expect(l.about).toBe('answer');
    expect(labels(l)[0]).toBe('Go to the answer');
    await chat.acceptCanned(db, 'sarah', id, (await last(id, 'canned')).id);
    l = await lantern(id);
    expect(l.topic).toBe('run');
    expect(l.about).toBe('answer');
    expect(l.happened).toMatch(/^You accepted/);
    await chat.lanternAct(db, 'sarah', id, (await lanternMsg(id)).id, 'ask');
    expect(((await last(id, 'assistant')).payload as { text: string }).text).toMatch(/about this answer/);
  });

  it('a chat with nothing in it, and a finished run, keep the general answer', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { text: 'How do I run a statement?' });
    let l = await lantern(id);
    expect(l.topic).toBe('run');
    expect(l.about).toBeUndefined();
    expect(l.happened).toMatch(/type @ to pick a workflow/);

    const nb = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    await chat.submitForm(db, 'sarah', nb, (await last(nb, 'form')).id);
    await chat.acceptReview(db, 'sarah', nb, (await last(nb, 'review')).id);
    await chat.emailVendor(db, 'sarah', nb);
    const [c] = await db.select().from(schema.chats).where(eq(schema.chats.id, nb));
    const [run] = await db.select().from(schema.runs).where(eq(schema.runs.id, c.runId!));
    expect(run?.status).toBe('done');
    await chat.sendInChat(db, 'sarah', 0, nb, { text: 'How do I run this?' });
    l = await lantern(nb);
    expect(l.about).toBeUndefined();
    expect(l.happened).toMatch(/type @ to pick a workflow/);
  });

  it('other how-to topics are unchanged in a chat with work in it', async () => {
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    await chat.sendInChat(db, 'sarah', 2, id, { text: 'How do I undo a fix?' });
    const l = await lantern(id);
    expect(l.topic).toBe('undo');
    expect(l.about).toBeUndefined();
  });
});
