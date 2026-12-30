import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;

describe('chat', () => {
  it('running an item that was put off until later marks it started, so it leaves Today', async () => {
    const { tasksFor } = await import('@/lib/queries');
    await db.insert(schema.startedTasks).values({ taskId: 'msg-priya', personaId: 'sarah', state: 'later' });
    expect((await tasksFor(db, 'sarah', 0, false)).find((r) => r.id === 'msg-priya')?.later).toBe(true);
    await chat.openTask(db, 'sarah', 0, 'msg-priya');
    expect((await tasksFor(db, 'sarah', 0, false)).some((r) => r.id === 'msg-priya')).toBe(false);
  });
  it('Northbridge from Home: inputs, form, review, accept as a saved answer, custodian query, done', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    expect((await msgs(id)).map((m) => m.kind)).toEqual(['user', 'steps', 'inputs', 'form']);
    const inputs = (await last(id, 'inputs')).payload as { rows: [string, string, boolean, string][] };
    expect(inputs.rows[1]).toEqual(['Cash ledger', 'Ledger record', false, 'The fund ledger isn\u2019t connected, so I\u2019ll ask you']);
    expect(await db.select().from(schema.startedTasks).where(eq(schema.startedTasks.taskId, 'in-lark'))).toHaveLength(1);
    // Half done, it stays on Home's Today with what it waits for and a way back; other lists still drop it.
    const { tasksFor } = await import('@/lib/queries');
    const onHome = async () => (await tasksFor(db, 'sarah', 0, false, { inProgress: true })).find((r) => r.id === 'in-lark')?.progress ?? null;
    expect(await onHome()).toEqual({ chatId: id, note: 'Started. Tend needs an answer from you to carry on.' });
    expect((await tasksFor(db, 'sarah', 0, false)).some((r) => r.id === 'in-lark')).toBe(false);
    // Opening it again goes back to the same chat, not a second run.
    expect(await chat.openTask(db, 'sarah', 0, 'in-lark')).toBe(id);
    expect(await db.select().from(schema.chats).where(eq(schema.chats.documentId, 'larkspur'))).toHaveLength(1);

    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    const rv = await last(id, 'review');
    const p = rv.payload as unknown as chat.ReviewPayload;
    expect(p.findings).toHaveLength(12);
    expect(p.findings.filter((f) => f.status === 'amber')).toHaveLength(2);
    expect(p.findings.filter((f) => f.status === 'red')).toHaveLength(1);
    expect((await onHome())?.note).toBe('Matched. Waiting for your review.');
    const facts = await db.select().from(schema.twinFacts).where(eq(schema.twinFacts.personaId, 'sarah'));
    expect(facts.some((f) => f.text === 'Morning statements are for Fund A')).toBe(true);

    await chat.acceptReview(db, 'sarah', id, rv.id);
    const wrap = (await last(id, 'wrap')).payload as { items: chat.WrapItem[]; next: string };
    expect(wrap.items).toEqual([expect.objectContaining({ k: 'keeper' })]);
    expect(wrap.next).toBe('Draft a custodian query');
    expect((await onHome())?.note).toBe('Reviewed. Next: draft custodian queries.');
    expect((await db.select().from(schema.keepers).where(eq(schema.keepers.runId, p.runId)))).toHaveLength(1);

    await chat.emailVendor(db, 'sarah', id);
    const draft = (await last(id, 'draft')).payload as { body: string };
    expect(draft.body).toMatch(/^Hi Ravi/);
    const [run] = await db.select().from(schema.runs).where(eq(schema.runs.id, p.runId));
    expect(run.status).toBe('done');
    expect(await onHome()).toBeNull();
    expect((await tasksFor(db, 'sarah', 0, false, { inProgress: true })).some((r) => r.id === 'in-lark')).toBe(false);
  });

  it('Halden: an edit becomes a skill gap, the missing EUR statement is context, a flag goes to tonight', async () => {
    const id = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    const rv = await last(id, 'review');
    await chat.setFindingStatus(db, 'sarah', id, rv.id, 'fx', 'red');
    await chat.flagFinding(db, 'sarah', id, rv.id, 'ssi', 'Should have escalated');
    await chat.acceptReview(db, 'sarah', id, rv.id);
    const w = await last(id, 'wrap');
    const items = (w.payload as { items: chat.WrapItem[] }).items;
    expect(items.map((i) => i.k)).toEqual(['gap', 'context', 'tonight']);
    expect(items[0].t).toMatch(/FX break Open/);
    const sig = await db.select().from(schema.signals).where(eq(schema.signals.runId, (rv.payload as unknown as chat.ReviewPayload).runId));
    expect(sig.map((s) => s.type).sort()).toEqual(['edit', 'flag']);
    await chat.wrapChoice(db, 'sarah', id, w.id, 1, 'context');
    expect((await db.select().from(schema.twinFacts).where(eq(schema.twinFacts.text, 'Wait for the EUR statement before matching')))).toHaveLength(1);
  });

  it('runs the workflow from @: picks a statement from the custodian inbox', async () => {
    const id = await chat.startChat(db, 'mike', 0, { workflowId: 'nda' });
    const start = await last(id, 'wfstart');
    await chat.pickInvoice(db, 'mike', 0, id, start.id, 'larkspur');
    expect((await msgs(id)).map((m) => m.kind)).toEqual(['user', 'wfstart', 'user', 'steps', 'inputs', 'form']);
  });

  it('single-skill tasks get a canned answer with a next step', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    const c = await last(id, 'canned');
    expect(c.payload).toMatchObject({ key: 'markup', skillId: 'markup' });
    await chat.cannedNext(db, 'sarah', id, 'reply');
    expect((await last(id, 'canned')).payload).toMatchObject({ key: 'reply' });
  });

  it('the credit note says it is the wrong skill', async () => {
    const id = await chat.startChat(db, 'sarah', 2, { documentId: 'license' });
    expect((await msgs(id)).map((m) => m.kind)).toEqual(['user', 'steps', 'wrongskill']);
  });
});

describe('chat when a step fails', () => {
  it('says why the check did not finish', async () => {
    // The mock model answers with a status the schema doesn't allow, like a bad live answer would.
    await db.update(schema.documents).set({ checks: [['terms', 'Payment terms', 'maybe', 9, 'Net 15', 'Net 15']] }).where(eq(schema.documents.id, 'corvane'));
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'corvane' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    expect(((await last(id, 'assistant')).payload as { text: string }).text).toMatch(/^The check didn\u2019t finish: .+\. Try again in a moment\.$/);
  });
});
