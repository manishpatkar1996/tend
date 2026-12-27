import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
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
import { LocalStore, memoryMode, safely, scrubForMemory, setMemoryStore, type MemoryStore, type Turn } from '@/lib/ai/memory';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const usage = { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 5, text: 5, reasoning: undefined } };

/** Records what would be sent to Mem0. */
class Recorder extends LocalStore {
  sent: { personaId: string; turns: Turn[]; metadata?: Record<string, unknown> }[] = [];
  async add(personaId: string, turns: Turn[], metadata?: Record<string, unknown>) { this.sent.push({ personaId, turns: turns.map((t) => ({ ...t, content: scrubForMemory(t.content) })), metadata }); return super.add(personaId, turns); }
}
let store: Recorder;
beforeEach(() => { store = new Recorder(); setMemoryStore(store); });

describe('memory', () => {
  it('uses the local stand-in without a Mem0 key, and scrubs amounts and accounts', () => {
    expect(memoryMode()).toBe('local');
    expect(scrubForMemory('Pay $2,520 to account ending 7714 for Halyard')).toBe('Pay an amount to an account for Halyard');
  });

  it('a chat turn is saved, and the next question gets the memory in the prompt', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { text: 'Rachel Kim approves any invoice over $50,000, so loop her in on those.' });
    await replyToChat(db, 'sarah', id);
    expect(store.sent[0]).toMatchObject({ personaId: 'sarah', metadata: { kind: 'chat' } });
    expect(store.sent[0].turns[0].content).toBe('Rachel Kim approves any invoice over an amount, so loop her in on those.');

    const id2 = await chat.startChat(db, 'sarah', 0, { text: 'Who approves a big invoice?' });
    const model = new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: 'Rachel Kim.' }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }) });
    const m = await replyToChat(db, 'sarah', id2, { model: model as never });
    const prompt = JSON.stringify(model.doGenerateCalls[0].prompt);
    expect(prompt).toContain('Remembered from earlier chats');
    expect(prompt).toContain('Rachel Kim approves any invoice');
    expect((m!.payload as { remembered: string[] }).remembered).toHaveLength(1);
    const ev = await db.select().from(schema.events).where(eq(schema.events.type, 'memory_search'));
    expect(ev.at(-1)?.data).toMatchObject({ store: 'local', found: 1 });
  });

  it('a corrected review tells memory how the person judged it; an uncorrected one does not', async () => {
    const id = await chat.startChat(db, 'mike', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    const rv = await last(id, 'review');
    await chat.setFindingStatus(db, 'mike', id, rv.id, 'rate', 'red');
    await chat.flagFinding(db, 'mike', id, rv.id, 'bank', 'Should have escalated');
    await chat.acceptReview(db, 'mike', id, rv.id);
    const sent = store.sent.find((x) => x.metadata?.kind === 'review')!;
    expect(sent.turns[0].content).toMatch(/^I reviewed the Halyard Facilities invoice check\. I changed "Rates match the contract" to red: .* I flagged "Bank details unchanged" as "Should have escalated"\.$/);
    expect(sent.turns[0].content).not.toMatch(/\$\d/);

    const before = store.sent.length;
    const id2 = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    await chat.submitForm(db, 'mike', id2, (await last(id2, 'form')).id);
    await chat.acceptReview(db, 'mike', id2, (await last(id2, 'review')).id);
    expect(store.sent.length).toBe(before);
  });

  it('a skill step in a run gets the person\u2019s memories about that vendor', async () => {
    await store.add('mike', [{ role: 'user', content: 'Halyard Facilities always sends the callout log a day late.' }]);
    const id = await chat.startChat(db, 'mike', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    const ev = (await db.select().from(schema.events).where(eq(schema.events.type, 'memory_search'))).filter((e) => e.runId);
    expect(ev.at(-1)?.data).toMatchObject({ found: 1, memories: ['Halyard Facilities always sends the callout log a day late.'] });
  });

  it('a Mem0 failure never breaks a reply', async () => {
    const broken: MemoryStore = { kind: 'mem0', add: async () => { throw new Error('down'); }, search: async () => { throw new Error('down'); }, addFact: async () => { throw new Error('down'); }, list: async () => [], remove: async () => {}, reset: async () => {} };
    setMemoryStore(broken);
    const id = await chat.startChat(db, 'sarah', 0, { text: 'What can you do?' });
    const m = await replyToChat(db, 'sarah', id);
    expect((m!.payload as { text: string }).text.length).toBeGreaterThan(0);
    const errs = await db.select().from(schema.events).where(eq(schema.events.type, 'memory_error'));
    expect(errs.map((e) => (e.data as { msg: string }).msg)).toEqual(expect.arrayContaining(['search: down', 'add: down']));
    expect(await safely('x', async () => { throw new Error('no'); }, 'fallback')).toBe('fallback');
  });
});
