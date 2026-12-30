import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed, resetDemo } from '@/db/seed';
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

describe('corporate action fork', () => {
  it('forks the cash skill, adds it to Corporate action breaks, matches the notice and saves an answer', async () => {
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    const ws = await last(id, 'wrongskill');
    await chat.forkCreditNote(db, 'sarah', 2, id, ws.id);
    const [k] = await db.select().from(schema.skills).where(eq(schema.skills.id, 'license'));
    expect(k).toMatchObject({ name: 'Match corporate action breaks', isNew: true, liveVersion: 1 });
    const step = (await db.select().from(schema.workflowSteps).where(eq(schema.workflowSteps.workflowId, 'lic'))).find((x) => x.name === 'Match the corporate action');
    expect(step).toMatchObject({ kind: 'skill', skillId: 'license' });
    expect((await db.select().from(schema.twins).where(eq(schema.twins.personaId, 'sarah')))[0].toolkit).toContain('license');
    await chat.checkCreditNote(db, 'sarah', 2, id);
    const rv = await last(id, 'review');
    const p = rv.payload as unknown as chat.ReviewPayload;
    expect(p.skillId).toBe('license');
    expect(p.findings.map((f) => f.check)).toEqual(['event', 'dup', 'original', 'amount', 'refund', 'period', 'curr']);
    expect(p.findings.every((f) => f.quoteOk)).toBe(true);
    await chat.acceptReview(db, 'sarah', id, rv.id);
    expect((await db.select().from(schema.keepers).where(eq(schema.keepers.skillId, 'license')))).toHaveLength(1);
    expect(((await last(id, 'note')).payload as { text: string }).text).toMatch(/Book the corporate action in the ledger/);
  });

  it('keeps the Larch split on Today with Continue from Start until the match is accepted', async () => {
    await resetDemo(db);
    const { tasksFor } = await import('@/lib/queries');
    const onHome = async () => (await tasksFor(db, 'sarah', 2, false, { inProgress: true })).find((r) => r.id === 'in-lic')?.progress ?? null;
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    // No skill yet: nothing runs, but the item stays with a way back to its chat.
    expect(await onHome()).toEqual({ chatId: id, note: 'Started. No skill for this yet: the chat can fork one.' });
    // Opening it again goes back to the same chat, not a second one.
    expect(await chat.openTask(db, 'sarah', 2, 'in-lic')).toBe(id);
    expect(await db.select().from(schema.chats).where(eq(schema.chats.documentId, 'license'))).toHaveLength(1);
    await chat.forkCreditNote(db, 'sarah', 2, id, (await last(id, 'wrongskill')).id);
    expect(await onHome()).toEqual({ chatId: id, note: 'Skill ready. Next: match it in the chat.' });
    await chat.checkCreditNote(db, 'sarah', 2, id);
    const [run] = await db.select().from(schema.runs).where(eq(schema.runs.documentId, 'license'));
    expect(run.taskId).toBe('in-lic');
    expect(await onHome()).toEqual({ chatId: id, note: 'Matched. Waiting for your review.' });
    await chat.acceptReview(db, 'sarah', id, (await last(id, 'review')).id);
    expect(await onHome()).toBeNull();
    expect((await tasksFor(db, 'sarah', 2, false, { inProgress: true })).some((r) => r.id === 'in-lic')).toBe(false);
  });

  it('counts the Larch split matched with Tend toward Corporate action breaks, by the month', async () => {
    await resetDemo(db);
    const { weekFor, workflowsWithSteps } = await import('@/lib/queries');
    const { coverage } = await import('@/lib/stats');
    const lic = async () => (await workflowsWithSteps(db, 'sarah')).find((w) => w.id === 'lic')!;
    const before = await lic();
    // Work that comes a few times a month is counted by the month, as Home's map says, not as one a week.
    expect(before).toMatchObject({ perWeek: 0, perLabel: 'A few times a month' });
    expect(coverage(before, await weekFor(db, 'sarah'))).toEqual([0, 2]);
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    await chat.forkCreditNote(db, 'sarah', 2, id, (await last(id, 'wrongskill')).id);
    await chat.checkCreditNote(db, 'sarah', 2, id);
    const week = await weekFor(db, 'sarah');
    expect(week.workflowRuns).toEqual({ lic: 1 });
    expect(week.statementRuns).toBe(0);
    expect(coverage(await lic(), week)).toEqual([1, 2]);
  });
});
