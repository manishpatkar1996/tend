import { describe, it, expect, beforeAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import { startRun, advanceUntilStopped, resume, type RunState } from '@/lib/runner';
import { instructionsFor, quoteCheck, runnerDeps, skillContext } from '@/lib/skills/executor';
import { mockModel } from '@/lib/ai/models';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});

const state = async (id: number) => (await db.select().from(schema.runs).where(eq(schema.runs.id, id)))[0].state as RunState;

describe('skill executor (mock model)', () => {
  it('builds instructions from SKILL.md, workflow preferences and twin facts', async () => {
    const c = await skillContext(db, 'nda', 'nda', 'sarah');
    expect(c.version).toBe(3);
    const ins = instructionsFor(c);
    expect(ins).toContain('Pay on the contract\u2019s terms');
    expect(ins).toContain('Never approve a payment on my behalf');
    expect(ins).toContain('never send, approve or pay');
  });

  it('quote check passes exact quotes and fails ones not on the cited line', () => {
    const lines: [number, string, string][] = [[9, 'Payment terms', 'Net 15'], [10, 'Remit to', 'Bank of America, account ending 2290']];
    const out = quoteCheck([
      { check: 'terms', status: 'amber', note: '', line: 9, quote: 'Net 15' },
      { check: 'bank', status: 'fine', note: '', line: 9, quote: 'account ending 2290' },
      { check: 'approve', status: 'fine', note: '', line: null, quote: null },
    ], lines);
    expect(out.map((f) => f.quoteOk)).toEqual([true, false, true]);
  });

  it('runs the Brightline invoice: asks for the PO when Coupa is off, 15 quoted findings, then the vendor email', async () => {
    const run = await startRun(db, { workflowId: 'nda', personaId: 'sarah', title: 'Brightline Consulting invoice', documentId: 'larkspur' });
    const deps = runnerDeps();
    expect(await advanceUntilStopped(db, run.id, deps)).toMatchObject({ status: 'needs_input' });
    expect((await state(run.id)).missingRequired).toEqual(['Purchase order']);
    await resume(db, run.id, { inputs: { 'Purchase order': true } });
    expect(await advanceUntilStopped(db, run.id, deps)).toMatchObject({ status: 'waiting' });
    const s = await state(run.id);
    expect(s.findings).toHaveLength(15);
    expect(s.findings!.every((f) => f.quoteOk)).toBe(true);
    expect(s.findings!.filter((f) => f.status === 'amber').map((f) => f.check).sort()).toEqual(['extra', 'terms']);
    await resume(db, run.id, { accept: true });
    expect(await advanceUntilStopped(db, run.id, deps)).toMatchObject({ status: 'waiting' });
    const s2 = await state(run.id);
    expect(s2.draft?.body).toMatch(/Hi Dana/);
    expect(s2.draft?.body).toMatch(/Kind regards/); // no "120 words" preference yet: the long draft
  });

  it('Halyard at v1.3: optional callout log missing, findings flag it', async () => {
    await db.update(schema.twins).set({ access: { coupa: true } }).where(eq(schema.twins.personaId, 'mike'));
    const run = await startRun(db, { workflowId: 'nda', personaId: 'mike', title: 'Halyard Facilities invoice', documentId: 'corvane' });
    expect(await advanceUntilStopped(db, run.id, runnerDeps())).toMatchObject({ status: 'waiting' });
    const s = await state(run.id);
    expect(s.missingOptional).toEqual(['Timesheet or delivery note']);
    expect(s.findings!.find((f) => f.check === 'rate')?.status).toBe('fine');
    expect(s.findings!.find((f) => f.check === 'bank')?.status).toBe('amber');
  });

  it('takes any model through the same path and marks a made-up quote', async () => {
    const run = await startRun(db, { workflowId: 'nda', personaId: 'mike', title: 'Brightline Consulting invoice', documentId: 'larkspur' });
    const model = mockModel(JSON.stringify({ findings: [{ check: 'terms', name: 'Payment terms', status: 'amber', note: 'Net 15', line: 9, quote: 'Net 45' }] }));
    await advanceUntilStopped(db, run.id, runnerDeps({ model }));
    const s = await state(run.id);
    expect(s.findings).toEqual([expect.objectContaining({ check: 'terms', quoteOk: false })]);
  });
});

describe('usage logging', () => {
  it('saves tokens on skill steps', async () => {
    const run = await startRun(db, { workflowId: 'nda', personaId: 'mike', title: 'Brightline Consulting invoice', documentId: 'larkspur' });
    await advanceUntilStopped(db, run.id, runnerDeps());
    const steps = await db.select().from(schema.runSteps).where(eq(schema.runSteps.runId, run.id));
    expect(steps.find((s) => s.kind === 'skill')?.tokensIn).toBeGreaterThan(0);
  });
});
