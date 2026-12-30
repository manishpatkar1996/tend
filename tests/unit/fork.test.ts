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

  it('Run workflow on Corporate action breaks says the step has no skill, then asks for the notice; the notice goes to the forked skill', async () => {
    await resetDemo(db);
    const kinds = async (id: string) => (await msgs(id)).map((m) => m.kind);
    const said = async (id: string) => ((await last(id, 'assistant')).payload as { text: string }).text;
    // Before the fork: no other skill's answer stands in, and no Accept to count.
    const a = await chat.startChat(db, 'sarah', 2, { workflowId: 'lic' });
    expect(await kinds(a)).toEqual(['user', 'assistant']);
    expect(await said(a)).toBe('Step 2, Match the corporate action, has no skill yet, so a run would stop there. Attach the notice with + and I\u2019ll show which cash checks still apply; you can fork a skill from them.');
    await chat.sendInChat(db, 'sarah', 2, a, { documentId: 'license' });
    expect((await kinds(a)).slice(-1)).toEqual(['wrongskill']);
    await chat.forkCreditNote(db, 'sarah', 2, a, (await last(a, 'wrongskill')).id);
    // After the fork: Run asks for the notice, and the notice is matched with the new skill, not offered the fork again.
    const b = await chat.startChat(db, 'sarah', 2, { workflowId: 'lic' });
    expect(await said(b)).toBe('Attach the notice with + and I\u2019ll match it with Match corporate action breaks v1.1.');
    await chat.sendInChat(db, 'sarah', 2, b, { documentId: 'license' });
    expect(await kinds(b)).toEqual(['user', 'assistant', 'user', 'steps', 'review']);
    expect(((await last(b, 'steps')).payload as { items: string[] }).items[0]).toBe('Reading Northbridge_Corporate_Action_LARCH_Split.pdf');
    expect(((await last(b, 'review')).payload as unknown as chat.ReviewPayload).skillId).toBe('license');
    // Attached again in the same chat: no second run.
    await chat.sendInChat(db, 'sarah', 2, b, { documentId: 'license' });
    expect(await said(b)).toBe('This chat has matched the notice already: its review is above.');
    expect((await kinds(b)).filter((k) => k === 'review')).toHaveLength(1);
  });

  it('a skill with no sample answer says nothing ran, under its own name', async () => {
    await resetDemo(db);
    const id = await chat.startChat(db, 'sarah', 0, { workflowId: 'notes' });
    const m = await msgs(id);
    expect(m.map((x) => x.kind)).toEqual(['user', 'assistant']);
    expect((m[1].payload as { text: string }).text).toMatch(/^Nothing ran: this demo has no sample answer for Review aged breaks v\d/);
    const k = await chat.startChat(db, 'sarah', 0, { skillId: 'policy' });
    expect(((await last(k, 'assistant')).payload as { text: string }).text).toMatch(/no sample answer for Answer an HR policy question/);
    expect((await msgs(k)).some((x) => x.kind === 'canned')).toBe(false);
  });

  it('a notice chat follows a fork made elsewhere, and Lantern there offers the fork, then the match', async () => {
    await resetDemo(db);
    const { tasksFor } = await import('@/lib/queries');
    const { chatMessagesFor } = await import('@/lib/chat/reply');
    const onHome = async () => (await tasksFor(db, 'sarah', 2, false, { inProgress: true })).find((r) => r.id === 'in-lic')?.progress?.note ?? null;
    type Lan = { topic: string; happened: string; todo: { label: string; action?: string; href?: string }[]; dismissed: boolean };
    const lan = async (id: string) => (await last(id, 'lantern')).payload as unknown as Lan;
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    // Lantern opened by hand on the notice: says why nothing matched and offers the fork, not the generic panel.
    await chat.askLantern(db, 'sarah', id, null);
    let l = await lan(id);
    expect(l.topic).toBe('notice');
    expect(l.happened).toMatch(/no skill matches corporate actions yet/);
    expect(l.todo.map((x) => x.label)).toEqual(['Fork a corporate action skill', 'See the workflow']);
    // Forked from New skill (Lantern's link on the workflow page): Today, the open Lantern and the model all follow.
    await chat.ensureCreditNoteSkill(db, 'sarah', 2);
    expect(await onHome()).toBe('Skill ready. Next: match it in the chat.');
    // The Lantern left open follows at once; reopening reads it again too.
    expect((await lan(id)).todo[0]).toEqual({ label: 'Match the corporate action', action: 'match' });
    await chat.lanternAct(db, 'sarah', id, (await last(id, 'lantern')).id, 'close', 2);
    await chat.askLantern(db, 'sarah', id, null);
    l = await lan(id);
    expect(l).toMatchObject({ topic: 'notice', dismissed: false });
    expect(l.happened).toBe('Match corporate action breaks is ready, and the Northbridge notice hasn\u2019t been matched yet.');
    expect(l.todo[0]).toEqual({ label: 'Match the corporate action', action: 'match' });
    const seen = (await chatMessagesFor(db, id)).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n');
    expect(seen).toContain('No corporate action skill yet at the time; Match corporate action breaks has been forked since.');
    // Match from Lantern: one run, tied to the item; Lantern now says where the run is.
    await chat.lanternAct(db, 'sarah', id, (await last(id, 'lantern')).id, 'match', 2);
    expect(((await last(id, 'review')).payload as unknown as chat.ReviewPayload).skillId).toBe('license');
    expect(await onHome()).toBe('Matched. Waiting for your review.');
    l = await lan(id);
    expect(l.topic).toBe('run_state');
    expect(l.todo[0].label).toBe('Go to the review');
  });

  it('Lantern\u2019s fork in the chat does what the card\u2019s button does', async () => {
    await resetDemo(db);
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    await chat.askLantern(db, 'sarah', id, null);
    await chat.lanternAct(db, 'sarah', id, (await last(id, 'lantern')).id, 'fork', 2);
    expect(((await last(id, 'wrongskill')).payload as { done?: boolean }).done).toBe(true);
    expect((await msgs(id)).filter((m) => m.kind === 'forked')).toHaveLength(1);
    expect(((await last(id, 'lantern')).payload as { todo: { action?: string }[] }).todo[0].action).toBe('match');
  });
});
