// Tend technical spike: one invoice workflow end to end, offline.
// Proves: workflow runner with persisted state and a human gate, a skill step as a
// ToolLoopAgent with tools + structured output, quote checking, tracing via step hooks,
// replay against keepers before a skill change, and overnight signal sorting.
import { ToolLoopAgent, tool, generateText, Output } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { pgTable, text, integer, jsonb, timestamp, serial } from 'drizzle-orm/pg-core';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

const t0 = Date.now();
const log = (...a) => console.log(`[${String(Date.now() - t0).padStart(4)}ms]`, ...a);

// ---------- schema (subset of the real one) ----------
const skillVersions = pgTable('skill_versions', { id: serial('id').primaryKey(), skillId: text('skill_id'), version: integer('version'), body: text('body'), status: text('status') });
const runs = pgTable('workflow_runs', { id: serial('id').primaryKey(), workflowId: text('workflow_id'), status: text('status'), stepIndex: integer('step_index'), state: jsonb('state'), createdAt: timestamp('created_at').defaultNow() });
const events = pgTable('events', { id: serial('id').primaryKey(), runId: integer('run_id'), type: text('type'), data: jsonb('data'), at: timestamp('at').defaultNow() });
const keepers = pgTable('keepers', { id: serial('id').primaryKey(), skillId: text('skill_id'), input: jsonb('input'), expected: jsonb('expected') });

const pg = new PGlite();
await pg.exec(`
create table skill_versions (id serial primary key, skill_id text, version int, body text, status text);
create table workflow_runs (id serial primary key, workflow_id text, status text, step_index int, state jsonb, created_at timestamp default now());
create table events (id serial primary key, run_id int, type text, data jsonb, at timestamp default now());
create table keepers (id serial primary key, skill_id text, input jsonb, expected jsonb);`);
const db = drizzle(pg);
const emit = (runId, type, data) => db.insert(events).values({ runId, type, data });

// ---------- sample data ----------
const INVOICE = { file: 'Halyard_Invoice_HF-0917.pdf', lines: { 4: 'PO-22904', 6: 'After-hours callouts: 14 hours at $180/hour (1.5 x standard rate) = $2,520.00', 10: 'Please note our new bank details: First Harbor Bank, account ending 7714', 11: 'Hours as per the attached November callout log' }, attachments: [] };
const PO = { 'PO-22904': { vendor: 'Halyard Facilities', monthly: 12000, afterHoursPreapproved: false } };
await db.insert(skillVersions).values({ skillId: 'check-invoice', version: 3, status: 'live', body: '# Check a vendor invoice\nRun the checks. Quote the invoice line for every finding.' });

// ---------- workflow definition (what the Flow UI edits) ----------
const WORKFLOW = {
  id: 'vendor-invoices',
  inputs: [{ key: 'invoice', required: true }, { key: 'po', required: true }, { key: 'timesheet', required: false }, { key: 'vendor', required: true }],
  steps: [
    { kind: 'gather' },
    { kind: 'skill', skillId: 'check-invoice', gate: false },
    { kind: 'you', name: 'Review and accept' },
    { kind: 'skill', skillId: 'email-vendor', when: (s) => s.findings.some((f) => f.status !== 'fine'), gate: true },
    { kind: 'you', name: 'Approve in Coupa', external: true }
  ]
};

// ---------- mock models (real build swaps in anthropic('claude-sonnet-5-5')) ----------
const usage = { inputTokens: { total: 900, noCache: 900, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 300, text: 300, reasoning: undefined } };
const findingsJson = (rateStatus) => JSON.stringify({ findings: [
  { check: 'rate', status: rateStatus, note: 'After-hours at 1.5x', line: 6, quote: '14 hours at $180/hour' },
  { check: 'bank', status: 'amber', note: 'New bank account', line: 10, quote: 'new bank details' },
  { check: 'timesheet', status: 'couldnt', note: 'Callout log not attached', line: 11, quote: 'attached November callout log' }
] });
const checkModel = (rateStatus = 'fine') => new MockLanguageModelV4({ doGenerate: [
  { content: [{ type: 'tool-call', toolCallId: 'c1', toolName: 'lookupPO', input: '{"po":"PO-22904"}' }], finishReason: { unified: 'tool-calls', raw: undefined }, usage, warnings: [] },
  { content: [{ type: 'text', text: findingsJson(rateStatus) }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }
] });
const textModel = (txt) => new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: txt }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }) });

const Findings = z.object({ findings: z.array(z.object({ check: z.string(), status: z.enum(['fine', 'amber', 'red', 'escalate', 'couldnt']), note: z.string(), line: z.number().nullable(), quote: z.string().nullable() })) });

async function runSkill(runId, skillId, model) {
  const [sv] = await db.select().from(skillVersions).where(eq(skillVersions.skillId, skillId));
  const agent = new ToolLoopAgent({
    model,
    instructions: sv.body,
    tools: { lookupPO: tool({ description: 'Look up a purchase order in Coupa', inputSchema: z.object({ po: z.string() }), execute: async ({ po }) => PO[po] ?? { error: 'not found' } }) },
    output: Output.object({ schema: Findings }),
    onStepFinish: async (step) => { await emit(runId, 'model_step', { skillId, version: sv.version, toolCalls: step.toolCalls?.map((c) => c.toolName), usage: step.usage?.totalTokens ?? null }); }
  });
  const res = await agent.generate({ prompt: JSON.stringify(INVOICE.lines) });
  // quote check: every quote must appear in the cited line, or the finding is downgraded
  const checked = res.output.findings.map((f) => ({ ...f, quoteOk: !f.quote || (INVOICE.lines[f.line] || '').includes(f.quote) }));
  await emit(runId, 'skill_result', { skillId, version: sv.version, findings: checked.length, quoteFailures: checked.filter((f) => !f.quoteOk).length });
  return checked;
}

// ---------- runner: advances until a gate, persisting after every step ----------
async function advance(runId, models) {
  let [run] = await db.select().from(runs).where(eq(runs.id, runId));
  let state = run.state; let i = run.stepIndex;
  while (i < WORKFLOW.steps.length) {
    const st = WORKFLOW.steps[i];
    if (st.kind === 'gather') {
      const have = { invoice: true, po: !!PO[INVOICE.lines[4]], timesheet: INVOICE.attachments.includes('timesheet'), vendor: true };
      const missingReq = WORKFLOW.inputs.filter((x) => x.required && !have[x.key]).map((x) => x.key);
      const missingOpt = WORKFLOW.inputs.filter((x) => !x.required && !have[x.key]).map((x) => x.key);
      await emit(runId, 'inputs_check', { have, missingReq, missingOpt });
      if (missingReq.length) { await db.update(runs).set({ status: 'needs_input', stepIndex: i, state }).where(eq(runs.id, runId)); return 'needs_input'; }
      state.missingOpt = missingOpt;
    } else if (st.kind === 'skill') {
      if (st.when && !st.when(state)) { await emit(runId, 'step_skipped', { i }); i++; continue; }
      if (st.skillId === 'check-invoice') state.findings = await runSkill(runId, st.skillId, models.check);
      else { const r = await generateText({ model: models.email, prompt: 'Draft vendor email' }); state.draft = r.text; await emit(runId, 'draft', { chars: r.text.length }); }
      if (st.gate) { await db.update(runs).set({ status: 'waiting', stepIndex: i, state }).where(eq(runs.id, runId)); await emit(runId, 'gate', { i, reason: 'ok_draft' }); return 'waiting'; }
    } else if (st.kind === 'you') {
      if (st.external) { await emit(runId, 'handoff', { to: 'Coupa' }); i++; continue; }
      await db.update(runs).set({ status: 'waiting', stepIndex: i, state }).where(eq(runs.id, runId)); await emit(runId, 'gate', { i, reason: st.name }); return 'waiting';
    }
    i++;
  }
  await db.update(runs).set({ status: 'done', stepIndex: i, state }).where(eq(runs.id, runId));
  return 'done';
}
async function resume(runId, decision, models) {
  const [run] = await db.select().from(runs).where(eq(runs.id, runId));
  const state = run.state;
  if (decision.edits) for (const e of decision.edits) { const f = state.findings.find((x) => x.check === e.check); await emit(runId, 'signal', { type: 'edit', check: e.check, from: f.status, to: e.to, reason: e.reason }); f.status = e.to; }
  if (decision.flags) for (const fl of decision.flags) await emit(runId, 'signal', { type: 'flag', ...fl });
  if (decision.accept) { await db.insert(keepers).values({ skillId: 'check-invoice', input: INVOICE.lines, expected: state.findings.map((f) => ({ check: f.check, status: f.status })) }); await emit(runId, 'accepted', {}); }
  await db.update(runs).set({ stepIndex: run.stepIndex + 1, state, status: 'running' }).where(eq(runs.id, runId));
  return advance(runId, models);
}

// ---------- replay: test a proposed skill version against keepers ----------
async function replay(skillId, candidateModelFor) {
  const ks = await db.select().from(keepers).where(eq(keepers.skillId, skillId));
  let pass = 0;
  for (const k of ks) { const out = await runSkill(0, skillId, candidateModelFor(k)); const same = k.expected.every((e) => (out.find((o) => o.check === e.check) || {}).status === e.status); if (same) pass++; }
  return { pass, total: ks.length };
}

// ================= run the story =================
const [{ id: runId }] = await db.insert(runs).values({ workflowId: WORKFLOW.id, status: 'running', stepIndex: 0, state: {} }).returning({ id: runs.id });
log('run started', runId);
log('advance ->', await advance(runId, { check: checkModel('fine'), email: textModel('Hi Tom, ...') }));
let [r] = await db.select().from(runs).where(eq(runs.id, runId));
log('paused at step', r.stepIndex, 'findings:', r.state.findings.map((f) => `${f.check}:${f.status}${f.quoteOk ? '' : '(quote failed)'}`).join(', '), 'optional missing:', r.state.missingOpt);
log('resume after review ->', await resume(runId, { accept: true, edits: [{ check: 'rate', to: 'red', reason: 'no pre-approval on PO' }], flags: [{ check: 'bank', reason: 'should have escalated' }] }, { check: checkModel(), email: textModel('Hi Tom, before we pay HF-0917: please send the pre-approval and the callout log.') }));
[r] = await db.select().from(runs).where(eq(runs.id, runId));
log('draft ready, waiting for OK:', JSON.stringify(r.state.draft));
log('resume after OK ->', await resume(runId, {}, {}));

// replay a candidate v4 that marks after-hours Red (should match the keeper we just saved)
const rp = await replay('check-invoice', () => checkModel('red'));
log(`replay v4 against keepers: ${rp.pass}/${rp.total} still right`);
const rpBad = await replay('check-invoice', () => checkModel('fine'));
log(`replay of an unchanged v3: ${rpBad.pass}/${rpBad.total} (the keeper now expects Red, so the old version fails)`);

// overnight: sort the day's signals into buckets with structured output
const sigs = (await db.select().from(events)).filter((e) => e.type === 'signal').map((e) => e.data);
const night = await generateText({
  model: textModel(JSON.stringify({ items: [{ signal: 0, bucket: 'skill_gap', proposal: 'After-hours without pre-approval is Red' }, { signal: 1, bucket: 'skill_gap', proposal: 'Changed bank details route to Treasury' }] })),
  output: Output.object({ schema: z.object({ items: z.array(z.object({ signal: z.number(), bucket: z.enum(['skill_gap', 'preference', 'missing_context', 'one_off']), proposal: z.string() })) }) }),
  prompt: JSON.stringify(sigs)
});
log('overnight buckets:', night.output.items.map((x) => `${x.bucket}: ${x.proposal}`).join(' | '));

const evs = await db.select().from(events);
log('events recorded:', evs.length, Object.entries(evs.reduce((a, e) => ((a[e.type] = (a[e.type] || 0) + 1), a), {})).map(([k, v]) => `${k}=${v}`).join(' '));
log('final status:', (await db.select().from(runs).where(eq(runs.id, runId)))[0].status);
