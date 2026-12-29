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
import { replyToChat, chatMessagesFor } from '@/lib/chat/reply';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { suggestionsFor, RichText } from '@/components/chat-stream';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;

describe('chat replies', () => {
  it('free text waits for a model reply; the workflow chat gets a useful summary', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { workflowId: 'nda' });
    // Northbridge already picked elsewhere would empty the inbox; here it is still pickable, so just ask.
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'can you summarise the task?' });
    expect((await last(id, 'user')).payload).toMatchObject({ awaitingReply: true });
    const m = await replyToChat(db, 'sarah', id);
    expect((m!.payload as { text: string }).text).toMatch(/Daily cash breaks|Attach/);
    expect((await last(id, 'user')).payload).not.toHaveProperty('awaitingReply');
    expect(await replyToChat(db, 'sarah', id)).toBeNull(); // only one reply per message
  });

  it('the model sees the findings, the person\u2019s edits and the limits', async () => {
    const id = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    const rv = await last(id, 'review');
    await chat.setFindingStatus(db, 'sarah', id, rv.id, 'fx', 'red');
    await chat.sendInChat(db, 'sarah', 1, id, { text: 'Why are the new instructions Explained?' });
    const model = new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: 'Because the wire used new settlement instructions (line 6).' }], finishReason: { unified: 'stop', raw: undefined }, usage: { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 5, text: 5, reasoning: undefined } }, warnings: [] }) });
    const m = await replyToChat(db, 'sarah', id, { model: model as never });
    expect((m!.payload as { text: string }).text).toBe('Because the wire used new settlement instructions (line 6).');
    const call = JSON.stringify(model.doGenerateCalls[0].prompt);
    expect(call).toContain('You are Tend, the work assistant for Sarah Chen');
    expect(call).toContain('You never send, approve or pay anything');
    expect(call).toContain('FX settlements: Open (changed by the person from Explained)');
    expect(call).toContain('Line 6. Outgoing wire');
    expect(call).toContain('Why are the new instructions Explained?');
  });

  it('turns cards into text in order, user turns first', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    const m = await chatMessagesFor(db, id);
    expect(m[0].role).toBe('user');
    expect(JSON.stringify(m)).toContain('Northbridge positions, Fund A');
  });

  it('workflow, skill and document picks never wait for the model', () => {
    expect(chat.needsModelReply({ text: 'hi' })).toBe(true);
    expect(chat.needsModelReply({ workflowId: 'nda' })).toBe(false);
    expect(chat.needsModelReply({ text: 'Draft a custodian query' })).toBe(false);
    expect(chat.needsModelReply({ text: 'How do I use you for cash breaks?' })).toBe(false);
  });
  it('the suggested questions get answers from the review in mock mode, citing lines', async () => {
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    const ask = async (text: string) => { await chat.sendInChat(db, 'mike', 0, id, { text }); return ((await replyToChat(db, 'mike', id))!.payload as { text: string }).text; };
    expect(await ask('Why is anything marked open?')).toMatch(/^One line is open[\s\S]*Wires \(line 8\): No expected receipt/);
    const decide = await ask('What still needs my decision?');
    expect(decide).toContain('Check these 3 lines, then Accept');
    expect(decide).toContain('Dividends and interest (line 6)');
    expect(await ask('Who should I query about it?')).toMatch(/^Northbridge Custody, since the open line is on their statement/);
  });

  it('suggested questions leave out what was already asked in the chat', () => {
    const base = { hasReview: true, accepted: false, drafted: false, hasDoc: true, lastAnswer: '' };
    expect(suggestionsFor(base)).toEqual(['What still needs my decision?', 'Why is anything marked open?']);
    expect(suggestionsFor({ ...base, asked: ['why is anything marked open'] })).toEqual(['What still needs my decision?', 'Summarise where this stands']);
    expect(suggestionsFor({ ...base, accepted: true, asked: ["What's still open?"] })).toEqual(['Who should I query about it?', 'Summarise where this stands']);
  });
  it('"lines 4 and 7" in a reply links each line on its own', () => {
    const html = renderToStaticMarkup(createElement(RichText, { text: 'See lines 4 and 7, and line 8.', openLine: () => {} }));
    expect(html.match(/<button[^>]*>[^<]*<\/button>/g)?.map((b) => b.replace(/<[^>]+>/g, ''))).toEqual(['lines 4', '7', 'line 8']);
    expect(html.replace(/<[^>]+>/g, '')).toBe('See lines 4 and 7, and line 8.');
    expect(renderToStaticMarkup(createElement(RichText, { text: 'lines 4 and 7' }))).toBe('<p>lines 4 and 7</p>');
  });

});
