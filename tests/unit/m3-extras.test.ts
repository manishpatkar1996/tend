import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { MockLanguageModelV4 } from 'ai/test';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { replyToChat } from '@/lib/chat/reply';
import { startRun, advanceUntilStopped, resume } from '@/lib/runner';
import { runnerDeps } from '@/lib/skills/executor';
import { costOf } from '@/lib/ai/models';
import { money } from '@/lib/format';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const usage = { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 5, text: 5, reasoning: undefined } };
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;

describe('cost', () => {
  it('prices Sonnet and Haiku per million tokens and formats it', () => {
    expect(costOf('skill', { inputTokens: 1_000_000, outputTokens: 100_000 })).toBeCloseTo(3);
    expect(costOf('fast', { inputTokens: 1_000_000, outputTokens: 0 })).toBeCloseTo(0.1);
    expect(money(0.0123)).toBe('$0.012');
    expect(money(0.004)).toBe('0.40\u00a2');
  });

  it('saves cost on skill steps and shows tokens and cost on the review', async () => {
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    const p = (await last(id, 'review')).payload as { tokens: number; cost: number; runId: number };
    expect(p.tokens).toBeGreaterThan(0);
    expect(p.cost).toBeGreaterThan(0);
    const steps = await db.select().from(schema.runSteps).where(eq(schema.runSteps.runId, p.runId));
    expect(steps.find((s) => s.kind === 'skill')?.cost).toBeGreaterThan(0);
  });
});

describe('Only when conditions the code doesn\u2019t know', () => {
  it('asks the condition model and skips the step when it says no', async () => {
    await db.update(schema.workflowSteps).set({ whenText: 'Only when the vendor is new to us' }).where(eq(schema.workflowSteps.skillId, 'reply'));
    const run = await startRun(db, { workflowId: 'nda', personaId: 'mike', title: 'Brightline Consulting invoice', documentId: 'larkspur' });
    const no = new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: JSON.stringify({ run: false, why: 'Brightline is an existing vendor' }) }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }) });
    const deps = runnerDeps({ conditionModel: no as never });
    await advanceUntilStopped(db, run.id, deps);
    await resume(db, run.id, { inputs: { 'Purchase order': true } });
    await advanceUntilStopped(db, run.id, deps);
    await resume(db, run.id, { accept: true });
    const r = await advanceUntilStopped(db, run.id, deps);
    expect(r.status).toBe('done');
    const ev = await db.select().from(schema.events).where(eq(schema.events.runId, run.id));
    expect(ev.find((e) => e.type === 'condition_model')?.data).toMatchObject({ run: false, why: 'Brightline is an existing vendor' });
    await db.update(schema.workflowSteps).set({ whenText: 'Only when something is Amber or Red' }).where(eq(schema.workflowSteps.skillId, 'reply'));
  });
});

describe('read-only tools in chat', () => {
  it('looks up a payment and answers from it', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { text: 'Has Kestrel been paid for October?' });
    const model = new MockLanguageModelV4({ doGenerate: [
      { content: [{ type: 'tool-call', toolCallId: 't1', toolName: 'lookupPayment', input: JSON.stringify({ invoiceOrVendor: 'Kestrel' }) }], finishReason: { unified: 'tool-calls', raw: undefined }, usage, warnings: [] },
      { content: [{ type: 'text', text: 'Yes. In the ERP, KS-1022 ($7,480) was paid on 28 October, reference PAY-87644.' }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] },
    ] });
    const m = await replyToChat(db, 'sarah', id, { model: model as never });
    expect((m!.payload as { text: string }).text).toMatch(/PAY-87644/);
    const toolResult = JSON.stringify(model.doGenerateCalls[1].prompt);
    expect(toolResult).toContain('PAY-87644'); // the tool's answer went back to the model
    const [ev] = (await db.select().from(schema.events).where(eq(schema.events.type, 'chat_reply'))).slice(-1);
    expect(ev.data).toMatchObject({ tools: ['lookupPayment'] });
  });
});

describe('missing context to the workflow', () => {
  it('makes the callout log a required input of Vendor invoices', async () => {
    const id = await chat.startChat(db, 'mike', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    await chat.acceptReview(db, 'mike', id, (await last(id, 'review')).id);
    const w = await last(id, 'wrap');
    const idx = (w.payload as { items: { k: string }[] }).items.findIndex((i) => i.k === 'context');
    await chat.wrapChoice(db, 'mike', id, w.id, idx, 'required');
    const [wf] = await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'nda'));
    expect(wf.inputs.find((i) => /Timesheet/.test(i.name))?.required).toBe('Required');
    // The next Halyard run stops and asks for it.
    const id2 = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    const [c] = await db.select().from(schema.chats).where(eq(schema.chats.id, id2));
    const [run] = await db.select().from(schema.runs).where(eq(schema.runs.id, c.runId!));
    expect((run.state as { missingRequired: string[] }).missingRequired).toContain('Timesheet or delivery note');
    await chat.submitForm(db, 'sarah', id2, (await last(id2, 'form')).id);
    expect(((await last(id2, 'assistant')).payload as { text: string }).text).toMatch(/^Vendor invoices needs timesheet or delivery note before it checks/);
  });
});
