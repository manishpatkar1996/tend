// The chat harness: prompt order for caching, shortening long chats, streaming, stopping and asking again.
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
import { replyToChat, streamReply, retryReply, chatMessagesFor, requestStop, stopRequested, type ReplyEvent } from '@/lib/chat/reply';
import { readOnlyTools } from '@/lib/ai/tools';

process.env.MOCK_STREAM_MS = '0';
let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const rows = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const usage = { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 5, text: 5, reasoning: undefined } };
const textModel = (text: string) => new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] }) });

describe('chat harness', () => {
  it('puts stable instructions first and cached, the document next and cached, and this turn\u2019s context last', async () => {
    const id = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    await chat.sendInChat(db, 'sarah', 1, id, { text: 'What does line 6 show?' });
    const model = textModel('A wire on new instructions.');
    await replyToChat(db, 'sarah', id, { model: model as never });
    const prompt = model.doGenerateCalls[0].prompt as { role: string; content: unknown; providerOptions?: { anthropic?: { cacheControl?: unknown } } }[];
    expect(prompt[0].role).toBe('system');
    expect(prompt[0].providerOptions?.anthropic?.cacheControl).toBeTruthy();
    expect(JSON.stringify(prompt[0].content)).not.toContain('Today in the demo'); // the day changes; it can't sit in the cached prefix
    const docMsg = prompt.find((m) => m.role === 'user' && JSON.stringify(m.content).includes('The document in this chat'));
    expect(JSON.stringify(docMsg?.providerOptions ?? (docMsg?.content as { providerOptions?: unknown }[] | undefined)?.at(-1))).toContain('ephemeral');
    const lastMsg = prompt[prompt.length - 1];
    expect(JSON.stringify(lastMsg.content)).toContain('What does line 6 show?');
    expect(JSON.stringify(lastMsg.content)).toMatch(/Today in the demo is \w+day/);
  });

  it('shortens long chats to the recent turns plus a line each for the rest', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { text: 'hello' });
    for (let i = 0; i < 12; i++) {
      await chat.sendInChat(db, 'sarah', 0, id, { text: `question number ${i} about the Northbridge statement and what it means for the cash ledger today` });
      await replyToChat(db, 'sarah', id, { model: textModel(`answer ${i}`) as never });
    }
    const m = await chatMessagesFor(db, id);
    expect(m.length).toBeLessThanOrEqual(16);
    expect(String(m[0].content)).toContain('Earlier in this chat, shortened');
    expect(JSON.stringify(m)).toContain('question number 11');
  });

  it('streams status, tool use and words, then saves the reply', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { text: 'hi' });
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'summarise where this stands' });
    const events: ReplyEvent[] = [];
    const m = await streamReply(db, 'sarah', id, { onEvent: (e) => events.push(e) });
    expect(events[0]).toEqual({ t: 'status', text: 'Reading the chat' });
    const words = events.filter((e) => e.t === 'text').map((e) => (e as { d: string }).d).join('');
    expect(words.length).toBeGreaterThan(10);
    expect((m!.payload as { text: string }).text).toBe(words.trim());
    expect(await streamReply(db, 'sarah', id, { onEvent: () => {} })).toBeNull(); // nothing left to answer
  });

  it('a stopped reply keeps what was written and isn\u2019t sent to memory', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { text: 'hi' });
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'summarise where this stands' });
    const ac = new AbortController();
    let n = 0;
    const m = await streamReply(db, 'sarah', id, { signal: ac.signal, onEvent: (e) => { if (e.t === 'text' && ++n === 2) ac.abort(); } });
    expect((m!.payload as { stopped?: boolean }).stopped).toBe(true);
    const since = new Date(Date.now() - 1000);
    expect(await stopRequested(db, id, since)).toBe(false);
    await requestStop(db, 'sarah', id);
    expect(await stopRequested(db, id, since)).toBe(true);
  });

  it('a failed reply says so plainly, and Ask again puts the question back', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { text: 'hi' });
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'what is open?' });
    const broken = new MockLanguageModelV4({ doGenerate: async () => { throw new Error('overloaded'); } });
    const m = await replyToChat(db, 'sarah', id, { model: broken as never });
    expect(m!.payload).toMatchObject({ error: true, text: 'I couldn\u2019t answer that just now.' });
    expect(await retryReply(db, 'sarah', id, m!.id)).toBe(true);
    const after = await rows(id);
    expect(after.some((r) => r.id === m!.id)).toBe(false);
    expect(after.at(-1)!.payload).toMatchObject({ awaitingReply: true });
    expect(await retryReply(db, 'mike', id, m!.id)).toBe(false); // not his chat
  });

  it('a failure while gathering the chat still leaves an answer to Ask again from, not a question with nothing under it', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { text: 'hi' });
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'what is open?' });
    // The question is claimed, then the next read fails (a database hiccup, say).
    const flaky = new Proxy(db, { get: (target, prop, recv) => (prop === 'select' ? () => { throw new Error('connection lost'); } : Reflect.get(target, prop, recv)) }) as Db;
    const events: ReplyEvent[] = [];
    const m = await streamReply(flaky, 'sarah', id, { onEvent: (e) => events.push(e) });
    expect(m!.payload).toMatchObject({ error: true, text: 'I couldn\u2019t answer that just now.', detail: 'connection lost' });
    expect(await retryReply(db, 'sarah', id, m!.id)).toBe(true);
    expect((await rows(id)).at(-1)!.payload).toMatchObject({ awaitingReply: true });
    const again = await replyToChat(db, 'sarah', id);
    expect(again!.payload).not.toHaveProperty('error');
  });

  it('tool misses tell the model what it can try instead', async () => {
    const tools = readOnlyTools(db, 'sarah');
    const miss = await tools.lookupCounterparty.execute!({ name: 'Zebra Trust' }, { toolCallId: 'x', messages: [] } as never) as { knownCounterparties?: string[] };
    expect(miss.knownCounterparties?.length).toBeGreaterThan(0);
    const hit = await tools.lookupCounterparty.execute!({ name: 'halden prime' }, { toolCallId: 'x', messages: [] } as never);
    expect(JSON.stringify(hit)).toContain('Halden');
  });
});
