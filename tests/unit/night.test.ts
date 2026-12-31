import { describe, it, expect, beforeAll } from 'vitest';
import { and, asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { runNight, scrub } from '@/lib/night';
import { acceptProposal, rejectProposal, undoProposal, addTreasuryStep, setPrepareAheadFor } from '@/lib/night/proposals';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const day = async () => (await db.select().from(schema.demoState))[0].day;
const props = async (personaId: string) => db.select().from(schema.proposals).where(eq(schema.proposals.personaId, personaId));
const live = async () => (await db.select().from(schema.skills).where(eq(schema.skills.id, 'nda')))[0].liveVersion;

describe('scrub', () => {
  it('removes counterparty names, amounts, accounts and references', () => {
    expect(scrub('Halden sent $250,000 to account ending 7714 on HP-30918', ['Halden Prime'])).toBe('a counterparty sent an amount to an account on a reference');
  });
});

describe('Monday to Wednesday', () => {
  it('Monday night: the accepted Northbridge match becomes a saved-answer note; Tuesday begins', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    await chat.acceptReview(db, 'sarah', id, (await last(id, 'review')).id);
    await chat.emailVendor(db, 'sarah', id);
    const r = await runNight(db);
    expect(r.steps[0]).toEqual(['Read today\u2019s runs', '1 run, accepted with no corrections']);
    expect(await day()).toBe(1);
    expect((await props('sarah')).find((p) => p.kind === 'info')?.title).toBe('Your Northbridge match is now a saved answer.');
  });

  it('Tuesday night: the Halden edit and flag become two skill fixes, replayed, plus a preference, a question and a tip', async () => {
    const id = (await chat.openTask(db, 'sarah', 1, 'in-corv'))!;
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    const rv = await last(id, 'review');
    await chat.setFindingStatus(db, 'sarah', id, rv.id, 'fx', 'red');
    await chat.flagFinding(db, 'sarah', id, rv.id, 'ssi', 'Should have escalated');
    await chat.acceptReview(db, 'sarah', id, rv.id);
    await chat.wrapChoice(db, 'sarah', id, (await last(id, 'wrap')).id, 0, 'once');
    const r = await runNight(db);
    expect(r.steps.map((s) => s[0])).toContain('Removed names and numbers');
    expect(r.steps.find((s) => s[0].startsWith('Checked against'))?.[1]).toBe('All still right. Suggested to Sarah as v1.5');
    expect(await day()).toBe(2);
    const sarah = await props('sarah');
    const fix = sarah.find((p) => p.kind === 'skill_change')!;
    expect(fix).toMatchObject({ status: 'open', tag: 'Updates skill: Match and explain cash breaks, to v1.5' });
    expect(fix.title).toMatch(/^Two fixes/);
    expect(sarah.some((p) => p.apply === 'p120')).toBe(true);
    expect(sarah.some((p) => p.kind === 'ask')).toBe(true);
    expect((await props('mike')).some((p) => p.kind === 'tip')).toBe(true);
    expect(sarah.find((p) => p.kind === 'info' && p.status === 'archived')).toBeTruthy(); // Monday's note made way
    const sig = await db.select().from(schema.signals).where(eq(schema.signals.type, 'edit'));
    expect(sig[0].scrubbed).not.toMatch(/Halden/);
    expect(sig[0].bucket).toBe('skill_gap');
    expect(await live()).toBe(3); // nothing applied by the night
  });

  it('Wednesday: accepting the fix applies v1.5, re-runs Halden to Treasury, tells Mike; undo goes back', async () => {
    const fix = (await props('sarah')).find((p) => p.kind === 'skill_change')!;
    const r = await acceptProposal(db, 'sarah', fix.id);
    expect(r?.result).toBe('Applied as v1.5. The Halden statement was re-run and the instruction change went to Treasury.');
    expect(await live()).toBe(5);
    const rerun = (await last(r!.chatId!, 'review')).payload as { rerun: boolean; version: number; findings: { check: string; status: string }[] };
    expect(rerun).toMatchObject({ rerun: true, version: 5 });
    expect(rerun.findings.find((f) => f.check === 'ssi')?.status).toBe('escalate');
    expect(rerun.findings.find((f) => f.check === 'fx')?.status).toBe('red');
    expect((await msgs(r!.chatId!)).some((m) => m.kind === 'esc')).toBe(true);
    expect((await props('mike')).some((p) => p.kind === 'changed')).toBe(true);
    const p120 = (await props('sarah')).find((p) => p.apply === 'p120')!;
    await acceptProposal(db, 'sarah', p120.id);
    expect((await db.select().from(schema.workflowPrefs).where(eq(schema.workflowPrefs.workflowId, 'nda'))).some((p) => /120 words/.test(p.text))).toBe(true);
    await undoProposal(db, 'sarah', fix.id);
    expect(await live()).toBe(3);
  });

  it('rejecting a suggestion leaves things as they were; the Treasury step is added once', async () => {
    await rejectProposal(db, 'sarah', 'p-copy');
    const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.id, 'p-copy'));
    expect(p.status).toBe('rejected');
    await addTreasuryStep(db);
    await addTreasuryStep(db);
    const steps = await db.select().from(schema.workflowSteps).where(and(eq(schema.workflowSteps.workflowId, 'nda')));
    expect(steps.filter((s) => /Treasury/.test(s.name))).toHaveLength(1);
  });
});

describe('Prepare ahead and the suggestion to start on arrival', () => {
  const stmt = async () => (await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'stmt')))[0];
  const sug = async () => (await db.select().from(schema.proposals).where(eq(schema.proposals.id, 'w-stmt')))[0];

  it('accepting "Start the match as soon as a position file arrives" turns on the Prepare ahead that Settings shows', async () => {
    expect((await stmt()).prepareAhead).toBe(false);
    const r = await acceptProposal(db, 'sarah', 'w-stmt');
    expect(r?.result).toMatch(/^Prepare ahead is on/);
    expect((await stmt()).prepareAhead).toBe(true);
  });

  it('turning Prepare ahead on in Settings settles the open suggestion; off leaves it settled; other workflows leave it alone', async () => {
    await db.update(schema.workflows).set({ prepareAhead: false }).where(eq(schema.workflows.id, 'stmt'));
    await db.update(schema.proposals).set({ status: 'open', result: null }).where(eq(schema.proposals.id, 'w-stmt'));
    await setPrepareAheadFor(db, 'sarah', 'nda', true);
    expect((await sug()).status).toBe('open');
    await setPrepareAheadFor(db, 'mike', 'stmt', true);
    expect((await sug()).status).toBe('open');
    await setPrepareAheadFor(db, 'sarah', 'stmt', true);
    expect(await sug()).toMatchObject({ status: 'accepted', result: 'Already on: you turned on Prepare ahead in Settings.' });
    await setPrepareAheadFor(db, 'sarah', 'stmt', false);
    expect((await stmt()).prepareAhead).toBe(false);
    expect((await sug()).status).toBe('accepted');
  });
});
