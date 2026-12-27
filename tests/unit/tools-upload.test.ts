import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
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
import { LocalStore, setMemoryStore } from '@/lib/ai/memory';
import { assistantSystem } from '@/lib/ai/prompts';
import { guessMeta, saveUpload, toLines, UploadError } from '@/lib/documents/upload';
import { composerData } from '@/lib/queries';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
let store: LocalStore;
beforeEach(() => { store = new LocalStore(); setMemoryStore(store); });
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const usage = { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 5, text: 5, reasoning: undefined } };
const pdf = new Uint8Array(readFileSync('tests/fixtures/corvid-statement.pdf'));

describe('remember and forget', () => {
  it('"remember that…" saves the fact on purpose, scrubbed, and the turn is not also sent for extraction', async () => {
    const id = await chat.startChat(db, 'mike', 0, { text: 'Remember that Tom at Halyard wants remittance advice for anything over $5,000' });
    const m = await replyToChat(db, 'mike', id);
    const p = m!.payload as { text: string; memory: { kind: string; text: string }[] };
    expect(p.memory).toEqual([{ kind: 'saved', text: 'Tom at Halyard wants remittance advice for anything over an amount' }]);
    expect(p.text).toMatch(/^Saved/);
    expect((await store.list('mike')).map((r) => r.text)).toEqual(['Tom at Halyard wants remittance advice for anything over an amount']);
    const ev = await db.select().from(schema.events).where(eq(schema.events.type, 'memory_remember'));
    expect(ev.at(-1)?.data).toMatchObject({ personaId: 'mike', store: 'local' });
    expect((await db.select().from(schema.events).where(eq(schema.events.type, 'memory_add'))).filter((e) => (e.data as { chatId: string }).chatId === id)).toHaveLength(0);
  });

  it('"forget…" deletes only that person\u2019s matching memory', async () => {
    await store.addFact('mike', 'Tom at Halyard wants remittance advice');
    await store.addFact('sarah', 'Tom at Halyard prefers email');
    const id = await chat.startChat(db, 'mike', 0, { text: 'Forget what I said about Tom at Halyard and remittance advice' });
    const m = await replyToChat(db, 'mike', id);
    expect((m!.payload as { memory: unknown[] }).memory).toEqual([{ kind: 'forgot', text: 'Tom at Halyard wants remittance advice' }]);
    expect(await store.list('mike')).toHaveLength(0);
    expect(await store.list('sarah')).toHaveLength(1);
  });

  it('forget ignores ids that belong to someone else', async () => {
    await store.addFact('sarah', 'Sarah keeps a separate list');
    const [theirs] = await store.list('sarah');
    const id = await chat.startChat(db, 'mike', 0, { text: 'Please drop that note' });
    const model = new MockLanguageModelV4({ doGenerate: [
      { content: [{ type: 'tool-call', toolCallId: 't1', toolName: 'forget', input: JSON.stringify({ ids: [theirs.id] }) }], finishReason: { unified: 'tool-calls', raw: undefined }, usage, warnings: [] },
      { content: [{ type: 'text', text: 'Nothing to delete.' }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] },
    ] });
    await replyToChat(db, 'mike', id, { model: model as never });
    expect(await store.list('sarah')).toHaveLength(1);
  });
});

describe('web search and fetch', () => {
  it('the prompt mentions the web only when it is on, and memories carry ids for forget', () => {
    const base = { person: { name: 'Sarah Chen', role: 'Operations analyst', team: 'Operations' }, facts: [], workflows: [], skills: [], today: 'Monday' };
    expect(assistantSystem(base)).not.toContain('webSearch');
    expect(assistantSystem({ ...base, web: true, remembered: [{ id: 'm1', text: 'Likes short emails' }] })).toMatch(/webSearch[\s\S]*Likes short emails \(id: m1\)/);
  });

  it('sources from the model are saved under the answer and counted in the cost', async () => {
    const id = await chat.startChat(db, 'mike', 0, { text: 'Is Corvid Bank a real bank?' });
    const model = new MockLanguageModelV4({ doGenerate: async () => ({ content: [
      { type: 'source', sourceType: 'url', id: 's1', url: 'https://example.com/corvid', title: 'Corvid Bank' },
      { type: 'source', sourceType: 'url', id: 's2', url: 'https://example.com/corvid', title: 'Duplicate' },
      { type: 'text', text: 'I found a listing for it, but it isn\u2019t on your counterparty list.' },
    ], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }) });
    const m = await replyToChat(db, 'mike', id, { model: model as never, web: true });
    expect((m!.payload as { sources: unknown[] }).sources).toEqual([{ url: 'https://example.com/corvid', title: 'Corvid Bank' }]);
    const tools = model.doGenerateCalls[0].tools?.map((x) => x.name) ?? [];
    expect(tools).toEqual(expect.arrayContaining(['webSearch', 'webFetch', 'remember', 'recall', 'forget', 'lookupCounterparty']));
  });

  it('mock mode offers no web tools', async () => {
    const id = await chat.startChat(db, 'mike', 0, { text: 'Look up Corvid Bank' });
    const model = new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: 'ok' }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }) });
    await replyToChat(db, 'mike', id, { model: model as never });
    expect(model.doGenerateCalls[0].tools?.map((x) => x.name)).not.toContain('webSearch');
  });
});

describe('PDF uploads', () => {
  it('reads lines and an account from the text', () => {
    const lines = toLines(['Corvid Bank\n\nCash statement\nAccount: Fund A USD cash account', 'Closing balance: $1,224,975.00 USD']);
    expect(lines).toEqual([[1, 'Page 1', 'Corvid Bank'], [2, 'Page 1', 'Cash statement'], [3, 'Page 1', 'Account: Fund A USD cash account'], [4, 'Page 2', 'Closing balance: $1,224,975.00 USD']]);
    expect(guessMeta(lines, 'x.pdf')).toMatchObject({ kind: 'statement', vendor: 'Corvid Bank', po: 'Fund A USD cash account' });
  });

  it('refuses files that aren\u2019t PDFs', async () => {
    await expect(saveUpload(db, 'mike', { name: 'a.pdf', bytes: new TextEncoder().encode('hello') })).rejects.toBeInstanceOf(UploadError);
  });

  it('an uploaded statement is offered to its owner only, and runs through the workflow', async () => {
    const up = await saveUpload(db, 'mike', { name: 'corvid-statement.pdf', bytes: pdf });
    expect(up).toMatchObject({ fileName: 'corvid-statement.pdf', kind: 'statement', uploaded: true });
    const [d] = await db.select().from(schema.documents).where(eq(schema.documents.id, up.id));
    expect(d).toMatchObject({ who: 'Corvid Bank', po: 'Fund A USD cash account', personaId: 'mike', mediaType: 'application/pdf' });
    expect(d.lines.length).toBeGreaterThan(8);
    expect((await composerData(db, 'mike', [])).documents[0]).toMatchObject({ id: up.id, uploaded: true });
    expect((await composerData(db, 'sarah', [])).documents.some((x) => x.id === up.id)).toBe(false);

    const id = await chat.startChat(db, 'mike', 0, { documentId: up.id });
    const inputs = (await last(id, 'inputs')).payload as { rows: [string, string, boolean, string][] };
    expect(inputs.rows.find((r) => r[0] === 'Settlement instruction list')![3]).toMatch(/Found, instructions on file/);
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    const review = (await last(id, 'review')).payload as { findings: { check: string; status: string; quoteOk?: boolean }[] };
    expect(review.findings.map((f) => f.check)).toEqual(['read', 'account', 'live']);
    expect(review.findings[0].quoteOk).toBe(true);
  });

  it('a live check sends the PDF along with its numbered lines', async () => {
    const up = await saveUpload(db, 'mike', { name: 'corvid-statement.pdf', bytes: pdf });
    const id = await chat.startChat(db, 'mike', 0, { text: 'What is the total on this?', documentId: null });
    await db.update(schema.chats).set({ documentId: up.id }).where(eq(schema.chats.id, id));
    const model = new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: '$1,224,975.' }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }) });
    await replyToChat(db, 'mike', id, { model: model as never });
    const prompt = JSON.stringify(model.doGenerateCalls[0].prompt);
    expect(prompt).toContain('application/pdf');
    expect(prompt).toContain('Closing balance: $1,224,975.00 USD');
  });
});
