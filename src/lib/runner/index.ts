// The workflow runner. State lives in Postgres; each call to advance() runs exactly one step and saves it.
// Ported from docs/spike/spike.mjs. Step kinds: tend (code), skill (the skill executor), you (always pauses),
// gap (blocks and asks for a skill). The client calls advance() until the run stops, and resume() at a gate.
import { checkInputRules, type InputRule } from './rules';
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { knownCondition } from './conditions';
import { costOf } from '@/lib/ai/models';
import type { AdvanceResult, Decision, Finding, RunContext, RunnerDeps, RunState, Step } from './types';

export * from './types';
export { knownCondition } from './conditions';

const emit = (db: Db, runId: number, type: string, data: Record<string, unknown> = {}) => db.insert(t.events).values({ runId, type, data });

/** A "you" step that happens outside Tend (clearing a break in the ledger, updating instructions): handed off, not waited on. */
export function isHandoff(step: Pick<Step, 'kind' | 'name' | 'description'>) {
  return step.kind === 'you' && /\b(in coupa|in the payment system|in the ledger|outside tend)\b/i.test(`${step.name} ${step.description ?? ''}`);
}

export const isGather = (step: Pick<Step, 'kind' | 'name'>) => step.kind === 'tend' && /^gather/i.test(step.name);

/** Start a run of a workflow. It begins at step 1, running. */
export async function startRun(db: Db, o: { workflowId: string; personaId: string; title: string; taskId?: string; documentId?: string; day?: number; state?: RunState; auto?: boolean }) {
  const [run] = await db.insert(t.runs).values({ workflowId: o.workflowId, personaId: o.personaId, title: o.title, taskId: o.taskId ?? null, documentId: o.documentId ?? null, day: o.day ?? 0, status: 'running', stepIndex: 0, state: o.state ?? {}, auto: !!o.auto }).returning();
  await emit(db, run.id, 'run_started', { workflowId: o.workflowId, auto: !!o.auto });
  return run;
}

async function load(db: Db, runId: number) {
  const [run] = await db.select().from(t.runs).where(eq(t.runs.id, runId));
  if (!run) throw new Error(`Run ${runId} not found`);
  const [workflow] = await db.select().from(t.workflows).where(eq(t.workflows.id, run.workflowId ?? ''));
  if (!workflow) throw new Error(`Workflow ${run.workflowId} not found`);
  const steps = await db.select().from(t.workflowSteps).where(eq(t.workflowSteps.workflowId, workflow.id)).orderBy(t.workflowSteps.position);
  return { run, workflow, steps };
}

type Outcome = { state: RunState; status: AdvanceResult['status']; stepIndex: number; stepStatus: string; output: Record<string, unknown> };

async function shouldRun(ctx: RunContext, step: Step, deps: RunnerDeps) {
  if (!step.whenText) return true;
  const known = knownCondition(step.whenText, ctx.state);
  const res = known ?? (deps.evaluateCondition ? { run: await deps.evaluateCondition(ctx, step.whenText), how: 'model' as const } : { run: true, how: 'default' as const });
  await emit(ctx.db, ctx.run.id, 'condition', { position: step.position, when: step.whenText, ...res });
  return res.run;
}

async function execute(ctx: RunContext, step: Step, deps: RunnerDeps): Promise<Outcome> {
  const { db, run, workflow } = ctx;
  const pos = step.position;
  const state: RunState = structuredClone(ctx.state);
  const next = (extra: Partial<Outcome> = {}): Outcome => ({ state, status: 'running', stepIndex: pos + 1, stepStatus: 'done', output: {}, ...extra });

  if (!(await shouldRun({ ...ctx, state }, step, deps))) {
    await emit(db, run.id, 'step_skipped', { position: pos, step: step.name });
    return next({ stepStatus: 'skipped' });
  }

  if (isGather(step)) {
    const found = { ...(await deps.gather({ ...ctx, state })), ...(state.provided ?? {}) };
    const missingRequired = workflow.inputs.filter((i) => i.required === 'Required' && !found[i.name]).map((i) => i.name);
    const missingOptional = workflow.inputs.filter((i) => i.required !== 'Required' && !found[i.name]).map((i) => i.name);
    Object.assign(state, { inputs: found, missingRequired, missingOptional });
    await emit(db, run.id, 'inputs_check', { found, missingRequired, missingOptional });
    if (missingRequired.length) {
      state.needs = { kind: 'inputs', missing: missingRequired };
      return { state, status: 'needs_input', stepIndex: pos, stepStatus: 'needs_input', output: { missingRequired } };
    }
    const rules = checkInputRules((workflow.inputRules ?? []) as InputRule[], found, workflow.inputs.map((i) => i.name));
    if (rules.length) await emit(db, run.id, 'input_rules', { rules });
    const stop = rules.find((r) => r.result === 'stop');
    if (stop) {
      state.needs = { kind: 'inputs', missing: stop.missing ?? [], rule: stop.text, why: stop.why };
      return { state, status: 'needs_input', stepIndex: pos, stepStatus: 'needs_input', output: { rule: stop.text } };
    }
    delete state.needs;
    return next({ output: { found, missingOptional } });
  }

  if (step.kind === 'tend') {
    await emit(db, run.id, 'tend_action', { position: pos, step: step.name });
    return next();
  }

  // A step with no skill yet, or one naming a skill that doesn't exist yet (the corporate action before the fork).
  const hasSkill = step.kind === 'skill' && !!step.skillId && (await db.select({ id: t.skills.id }).from(t.skills).where(eq(t.skills.id, step.skillId))).length > 0;
  if (step.kind === 'gap' || (step.kind === 'skill' && !hasSkill)) {
    state.needs = { kind: 'skill', position: pos, step: step.name };
    await emit(db, run.id, 'needs_skill', { position: pos, step: step.name });
    return { state, status: 'needs_input', stepIndex: pos, stepStatus: 'needs_input', output: {} };
  }

  if (step.kind === 'skill') {
    const out = await deps.runSkill({ ...ctx, state }, step);
    if (out.kind === 'findings') {
      state.findings = out.findings;
      state.findingsBy = { skillId: step.skillId!, version: out.version };
      await db.delete(t.findings).where(eq(t.findings.runId, run.id));
      if (out.findings.length) await db.insert(t.findings).values(out.findings.map((f) => ({ runId: run.id, check: f.check, name: f.name ?? f.check, status: f.status, note: f.note, line: f.line, quote: f.quote, quoteOk: f.quoteOk ?? null })));
    } else if (out.kind === 'draft') state.draft = out.draft;
    else state.answer = out.text;
    await emit(db, run.id, 'skill_result', { position: pos, skillId: step.skillId, version: out.version, kind: out.kind, findings: out.kind === 'findings' ? out.findings.length : undefined, quoteFailures: out.kind === 'findings' ? out.findings.filter((f) => f.quoteOk === false).length : undefined });
    const usage = (out as { usage?: { inputTokens?: number; outputTokens?: number } }).usage;
    if (step.gate) {
      state.waitingFor = { position: pos, kind: 'ok', step: step.name };
      await emit(db, run.id, 'gate', { position: pos, reason: 'ok', step: step.name });
      return { state, status: 'waiting', stepIndex: pos, stepStatus: 'done', output: { kind: out.kind, usage } };
    }
    return next({ output: { kind: out.kind, usage } });
  }

  // you
  if (isHandoff(step)) {
    await emit(db, run.id, 'handoff', { position: pos, step: step.name });
    return next({ stepStatus: 'handed_off' });
  }
  state.waitingFor = { position: pos, kind: 'review', step: step.name };
  await emit(db, run.id, 'gate', { position: pos, reason: 'review', step: step.name });
  return { state, status: 'waiting', stepIndex: pos, stepStatus: 'waiting', output: {} };
}

/**
 * Run the next step of a run and save it. Returns where the run stopped. Calling it again for a step that
 * already finished (a retried request) returns the saved result without running the step again.
 */
export async function advance(db: Db, runId: number, deps: RunnerDeps): Promise<AdvanceResult> {
  const { run, workflow, steps } = await load(db, runId);
  if (run.status !== 'running') return { status: run.status as AdvanceResult['status'], position: run.stepIndex };
  const pos = run.stepIndex;
  if (pos >= steps.length) {
    await db.update(t.runs).set({ status: 'done', finishedAt: new Date() }).where(eq(t.runs.id, runId));
    await emit(db, runId, 'run_done', {});
    return { status: 'done', position: pos };
  }
  const step = steps[pos];

  const [saved] = await db.select().from(t.runSteps).where(and(eq(t.runSteps.runId, runId), eq(t.runSteps.position, pos)));
  if (saved && saved.status !== 'needs_input' && saved.status !== 'waiting') {
    const o = saved.output as { after?: { state: RunState; status: AdvanceResult['status']; stepIndex: number } } | null;
    if (o?.after) {
      await db.update(t.runs).set({ state: o.after.state, status: o.after.status, stepIndex: o.after.stepIndex }).where(eq(t.runs.id, runId));
      return { status: o.after.status, position: o.after.stepIndex, step: step.name, replayed: true };
    }
  }

  const ctx: RunContext = { db, run, workflow, steps, state: (run.state ?? {}) as RunState };
  let out: Outcome;
  try {
    out = await execute(ctx, step, deps);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db.insert(t.runSteps).values({ runId, position: pos, kind: step.kind, status: 'failed', output: { error: message } }).onConflictDoUpdate({ target: [t.runSteps.runId, t.runSteps.position], set: { status: 'failed', output: { error: message } } });
    await db.update(t.runs).set({ status: 'failed' }).where(eq(t.runs.id, runId));
    await emit(db, runId, 'step_failed', { position: pos, error: message });
    return { status: 'failed', position: pos, step: step.name };
  }
  const after = { state: out.state, status: out.status, stepIndex: out.stepIndex };
  const finished = out.stepStatus === 'waiting' || out.stepStatus === 'needs_input' ? null : new Date();
  const u = out.output.usage as { inputTokens?: number; outputTokens?: number } | undefined;
  const tokens = { tokensIn: u?.inputTokens ?? null, tokensOut: u?.outputTokens ?? null, cost: u ? costOf('skill', u) : null };
  await db.insert(t.runSteps).values({ runId, position: pos, kind: step.kind, status: out.stepStatus, output: { ...out.output, after }, finishedAt: finished, ...tokens })
    .onConflictDoUpdate({ target: [t.runSteps.runId, t.runSteps.position], set: { status: out.stepStatus, output: { ...out.output, after }, finishedAt: finished, ...tokens } });
  await db.update(t.runs).set(after).where(eq(t.runs.id, runId));
  return { status: out.status, position: out.stepIndex, step: step.name };
}

/** Keep calling advance() until the run stops at a gate, a missing input, the end, or a failure. */
export async function advanceUntilStopped(db: Db, runId: number, deps: RunnerDeps, maxSteps = 20): Promise<AdvanceResult> {
  let r: AdvanceResult = { status: 'running', position: 0 };
  for (let i = 0; i < maxSteps && r.status === 'running'; i++) r = await advance(db, runId, deps);
  return r;
}

const finalStatus = (f: Finding) => f.editedTo ?? f.status;

/**
 * Take the person's decision at a gate (review, OK on a draft) or the inputs they gave when asked, and set
 * the run running again. Call advance() afterwards.
 */
export async function resume(db: Db, runId: number, d: Decision): Promise<AdvanceResult> {
  const { run } = await load(db, runId);
  const state = structuredClone((run.state ?? {}) as RunState);
  const pos = run.stepIndex;

  if (run.status === 'needs_input') {
    if (d.inputs) state.provided = { ...(state.provided ?? {}), ...d.inputs };
    await db.update(t.runs).set({ state, status: 'running' }).where(eq(t.runs.id, runId));
    await emit(db, runId, 'resumed', { position: pos, inputs: d.inputs ?? null });
    return { status: 'running', position: pos };
  }
  if (run.status !== 'waiting') return { status: run.status as AdvanceResult['status'], position: pos };

  const signal = (type: string, payload: Record<string, unknown>) => db.insert(t.signals).values({ runId, personaId: run.personaId, type, payload });
  if (state.waitingFor?.kind === 'review') {
    for (const e of d.edits ?? []) {
      const f = state.findings?.find((x) => x.check === e.check);
      if (!f) continue;
      await signal('edit', { check: e.check, from: f.status, to: e.to, reason: e.reason ?? null, skillId: state.findingsBy?.skillId, version: state.findingsBy?.version });
      f.editedTo = e.to;
      await db.update(t.findings).set({ editedTo: e.to }).where(and(eq(t.findings.runId, runId), eq(t.findings.check, e.check)));
    }
    for (const fl of d.flags ?? []) {
      const f = state.findings?.find((x) => x.check === fl.check);
      if (f) f.flag = fl.reason;
      await signal('flag', { check: fl.check, reason: fl.reason, skillId: state.findingsBy?.skillId, version: state.findingsBy?.version });
      await db.update(t.findings).set({ flag: fl.reason }).where(and(eq(t.findings.runId, runId), eq(t.findings.check, fl.check)));
    }
    if (d.accept) {
      if (!d.edits?.length && !d.flags?.length) await signal('accept', { skillId: state.findingsBy?.skillId, version: state.findingsBy?.version });
      if (state.findingsBy && state.findings?.length) {
        // A flag without an edit says the finding is wrong but not what's right, so that check isn't part of the saved answer.
        const expected = state.findings.filter((f) => !f.flag || f.editedTo).map((f) => ({ check: f.check, status: finalStatus(f) }));
        await db.insert(t.keepers).values({ skillId: state.findingsBy.skillId, runId, documentId: run.documentId, label: run.title, expected });
      }
      await emit(db, runId, 'accepted', { edits: d.edits?.length ?? 0, flags: d.flags?.length ?? 0 });
    }
  } else if (state.waitingFor?.kind === 'ok') {
    if (d.approvedDraft && state.draft && d.approvedDraft.body !== state.draft.body) await signal('draft_edit', { before: state.draft.body, after: d.approvedDraft.body });
    if (d.approvedDraft) state.draft = d.approvedDraft;
    await emit(db, runId, 'approved', { position: pos });
  }

  await db.update(t.runSteps).set({ status: 'done', finishedAt: new Date(), output: sql`coalesce(${t.runSteps.output}, '{}'::jsonb) || ${JSON.stringify({ decision: d })}::jsonb` }).where(and(eq(t.runSteps.runId, runId), eq(t.runSteps.position, pos)));
  delete state.waitingFor;
  await db.update(t.runs).set({ state, status: 'running', stepIndex: pos + 1 }).where(eq(t.runs.id, runId));
  return { status: 'running', position: pos + 1 };
}
