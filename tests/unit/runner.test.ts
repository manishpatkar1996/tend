import { describe, it, expect, beforeAll } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import { startRun, advance, advanceUntilStopped, resume, isHandoff, knownCondition, type RunnerDeps, type Finding } from '@/lib/runner';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});

const halyard: Finding[] = [
  { check: 'rate', status: 'fine', note: 'After-hours at 1.5x', line: 6, quote: '14 hours at $180/hour', quoteOk: true },
  { check: 'bank', status: 'amber', note: 'New bank account', line: 10, quote: 'new bank details', quoteOk: true },
  { check: 'timesheet', status: 'couldnt', note: 'Callout log not attached', line: 11, quote: 'attached November callout log', quoteOk: true },
];
const clean: Finding[] = [{ check: 'rate', status: 'fine', note: 'Matches the contract', line: 4, quote: '$150/hour', quoteOk: true }];

function deps(o: { have?: Record<string, boolean>; findings?: Finding[] } = {}) {
  const calls: string[] = [];
  const d: RunnerDeps = {
    gather: async () => o.have ?? { 'The invoice': true, 'Purchase order': true, 'Vendor record': true },
    runSkill: async (_ctx, step) => {
      calls.push(step.skillId!);
      if (step.skillId === 'reply') return { kind: 'draft', version: 2, draft: { to: 'Tom', subject: 'HF-0917', body: 'Hi Tom, please send the callout log.' } };
      return { kind: 'findings', version: 3, findings: o.findings ?? halyard };
    },
  };
  return { d, calls };
}

const run = (title = 'Halyard Facilities invoice') => startRun(db, { workflowId: 'nda', personaId: 'sarah', title, documentId: 'corvane', day: 1 });
const events = async (runId: number) => (await db.select().from(schema.events).where(eq(schema.events.runId, runId))).map((e) => e.type);

describe('runner', () => {
  it('runs one step per call and stops at your review', async () => {
    const r = await run();
    const { d, calls } = deps();
    expect(await advance(db, r.id, d)).toMatchObject({ status: 'running', position: 1, step: 'Gather the inputs' });
    expect(calls).toEqual([]);
    expect(await advance(db, r.id, d)).toMatchObject({ status: 'running', position: 2, step: 'Check the invoice' });
    expect(calls).toEqual(['nda']);
    expect(await advance(db, r.id, d)).toMatchObject({ status: 'waiting', position: 2, step: 'Review and accept' });
    const [saved] = await db.select().from(schema.runs).where(eq(schema.runs.id, r.id));
    expect(saved.state).toMatchObject({ missingOptional: ['Timesheet or delivery note'], waitingFor: { kind: 'review', position: 2 } });
    expect(await db.select().from(schema.findings).where(eq(schema.findings.runId, r.id))).toHaveLength(3);
    // Advancing while waiting does nothing.
    expect(await advance(db, r.id, d)).toMatchObject({ status: 'waiting', position: 2 });
    expect(calls).toEqual(['nda']);
  });

  it('takes edits and flags at review, drafts the email only when something is not fine, waits for the OK, hands off', async () => {
    const r = await run();
    const { d, calls } = deps();
    expect((await advanceUntilStopped(db, r.id, d)).status).toBe('waiting');
    await resume(db, r.id, { accept: true, edits: [{ check: 'rate', to: 'red', reason: 'No pre-approval on the PO' }], flags: [{ check: 'bank', reason: 'Should have escalated' }] });
    expect(await advanceUntilStopped(db, r.id, d)).toMatchObject({ status: 'waiting', position: 3, step: 'Email the vendor about any issues' });
    expect(calls).toEqual(['nda', 'reply']);
    await resume(db, r.id, { approvedDraft: { to: 'Tom', subject: 'HF-0917', body: 'Hi Tom, please send the pre-approval and the callout log.' } });
    expect(await advanceUntilStopped(db, r.id, d)).toMatchObject({ status: 'done' });

    const sig = await db.select().from(schema.signals).where(eq(schema.signals.runId, r.id));
    expect(sig.map((s) => s.type).sort()).toEqual(['draft_edit', 'edit', 'flag']);
    const [k] = await db.select().from(schema.keepers).where(eq(schema.keepers.runId, r.id));
    expect(k.expected).toEqual([{ check: 'rate', status: 'red' }, { check: 'timesheet', status: 'couldnt' }]); // the flagged bank check is left out
    const [rate] = await db.select().from(schema.findings).where(and(eq(schema.findings.runId, r.id), eq(schema.findings.check, 'rate')));
    expect(rate.editedTo).toBe('red');
    const ev = await events(r.id);
    expect(ev).toEqual(expect.arrayContaining(['run_started', 'inputs_check', 'skill_result', 'gate', 'accepted', 'condition', 'approved', 'handoff', 'run_done']));
    const steps = await db.select().from(schema.runSteps).where(eq(schema.runSteps.runId, r.id)).orderBy(schema.runSteps.position);
    expect(steps.map((s) => s.status)).toEqual(['done', 'done', 'done', 'done', 'handed_off']);
  });

  it('skips the email when every finding is fine, and saves a keeper with no signals but accept', async () => {
    const r = await run('Orion Data invoice');
    const { d, calls } = deps({ findings: clean });
    await advanceUntilStopped(db, r.id, d);
    await resume(db, r.id, { accept: true });
    expect(await advanceUntilStopped(db, r.id, d)).toMatchObject({ status: 'done' });
    expect(calls).toEqual(['nda']);
    expect(await events(r.id)).toContain('step_skipped');
    const sig = await db.select().from(schema.signals).where(eq(schema.signals.runId, r.id));
    expect(sig.map((s) => s.type)).toEqual(['accept']);
  });

  it('stops for a missing required input and carries on once it is given', async () => {
    const r = await run('Pellucid Research invoice');
    const { d, calls } = deps({ have: { 'The invoice': true, 'Vendor record': true } });
    expect(await advance(db, r.id, d)).toMatchObject({ status: 'needs_input', position: 0 });
    const [saved] = await db.select().from(schema.runs).where(eq(schema.runs.id, r.id));
    expect(saved.state).toMatchObject({ needs: { kind: 'inputs', missing: ['Purchase order'] } });
    expect(calls).toEqual([]);
    await resume(db, r.id, { inputs: { 'Purchase order': true } });
    expect(await advance(db, r.id, d)).toMatchObject({ status: 'running', position: 1 });
    expect(await advance(db, r.id, d)).toMatchObject({ status: 'running', position: 2 });
  });

  it('repeating an advance for a step that already finished returns the saved result', async () => {
    const r = await run('Retried request');
    const { d, calls } = deps();
    await advance(db, r.id, d); // gather
    await advance(db, r.id, d); // check
    // Simulate a request that saved the step but died before moving the run on.
    await db.update(schema.runs).set({ stepIndex: 1, status: 'running', state: {} }).where(eq(schema.runs.id, r.id));
    const again = await advance(db, r.id, d);
    expect(again).toMatchObject({ status: 'running', position: 2, replayed: true });
    expect(calls).toEqual(['nda']);
    const [saved] = await db.select().from(schema.runs).where(eq(schema.runs.id, r.id));
    expect((saved.state as { findings: unknown[] }).findings).toHaveLength(3);
  });

  it('blocks on a step with no skill', async () => {
    const r = await startRun(db, { workflowId: 'lic', personaId: 'sarah', title: 'Brightline credit note', documentId: 'license', day: 2 });
    const { d } = deps();
    const res = await advanceUntilStopped(db, r.id, { ...d, gather: async (ctx) => Object.fromEntries(ctx.workflow.inputs.map((i) => [i.name, true])) });
    expect(res).toMatchObject({ status: 'needs_input', position: 1, step: 'Check the credit note' });
    expect(await events(r.id)).toContain('needs_skill');
  });

  it('marks the run failed when a step throws', async () => {
    const r = await run('Broken');
    const d: RunnerDeps = { gather: async () => { throw new Error('Coupa is down'); }, runSkill: async () => { throw new Error('unused'); } };
    expect(await advance(db, r.id, d)).toMatchObject({ status: 'failed', position: 0 });
    expect(await events(r.id)).toContain('step_failed');
  });
});

describe('conditions and hand-offs', () => {
  it('decides known conditions in code', () => {
    expect(knownCondition('Only when something is Amber or Red', { findings: clean })).toMatchObject({ run: false, how: 'code' });
    expect(knownCondition('Only when something is Amber or Red', { findings: [{ ...clean[0], editedTo: 'red' }] })?.run).toBe(true);
    expect(knownCondition('Only when the bank details changed', { findings: halyard })?.run).toBe(true);
    expect(knownCondition('Only when the amount is over $50,000', { amount: 45050 })?.run).toBe(false);
    expect(knownCondition('Only when the vendor is new', {})).toBeNull();
  });
  it('treats approving in Coupa as a hand-off, and your review as a gate', () => {
    expect(isHandoff({ kind: 'you', name: 'Approve in the payment system', description: 'You approve the invoice in Coupa.' })).toBe(true);
    expect(isHandoff({ kind: 'you', name: 'Add the vendor in Coupa', description: 'Outside Tend' })).toBe(true);
    expect(isHandoff({ kind: 'you', name: 'Review and accept', description: 'Change any finding that’s wrong' })).toBe(false);
  });
  it('asks a model for unknown conditions, or runs by default', async () => {
    const r = await startRun(db, { workflowId: 'nda', personaId: 'sarah', title: 'Condition test', day: 1 });
    await db.update(schema.workflowSteps).set({ whenText: 'Only when the vendor is new' }).where(and(eq(schema.workflowSteps.workflowId, 'nda'), eq(schema.workflowSteps.position, 0)));
    const asked: string[] = [];
    const { d } = deps();
    await advance(db, r.id, { ...d, evaluateCondition: async (_c, w) => { asked.push(w); return false; } });
    expect(asked).toEqual(['Only when the vendor is new']);
    expect(await events(r.id)).toContain('step_skipped');
    await db.update(schema.workflowSteps).set({ whenText: null }).where(and(eq(schema.workflowSteps.workflowId, 'nda'), eq(schema.workflowSteps.position, 0)));
  });
});
