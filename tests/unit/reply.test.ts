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
    // Brightline already picked elsewhere would empty the inbox; here it is still pickable, so just ask.
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'can you summarise the task?' });
    expect((await last(id, 'user')).payload).toMatchObject({ awaitingReply: true });
    const m = await replyToChat(db, 'sarah', id);
    expect((m!.payload as { text: string }).text).toMatch(/Vendor invoices|Attach/);
    expect((await last(id, 'user')).payload).not.toHaveProperty('awaitingReply');
    expect(await replyToChat(db, 'sarah', id)).toBeNull(); // only one reply per message
  });

  it('the model sees the findings, the person\u2019s edits and the limits', async () => {
    const id = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    const rv = await last(id, 'review');
    await chat.setFindingStatus(db, 'sarah', id, rv.id, 'rate', 'red');
    await chat.sendInChat(db, 'sarah', 1, id, { text: 'Why is the bank line Amber?' });
    const model = new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: 'Because the bank details changed (line 10).' }], finishReason: { unified: 'stop', raw: undefined }, usage: { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 5, text: 5, reasoning: undefined } }, warnings: [] }) });
    const m = await replyToChat(db, 'sarah', id, { model: model as never });
    expect((m!.payload as { text: string }).text).toBe('Because the bank details changed (line 10).');
    const call = JSON.stringify(model.doGenerateCalls[0].prompt);
    expect(call).toContain('You are Tend, the work assistant for Sarah Chen');
    expect(call).toContain('You never send, approve or pay anything');
    expect(call).toContain('Rates match the contract: Red (changed by the person from Fine)');
    expect(call).toContain('Line 10. Remit to');
    expect(call).toContain('Why is the bank line Amber?');
  });

  it('turns cards into text in order, user turns first', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    const m = await chatMessagesFor(db, id);
    expect(m[0].role).toBe('user');
    expect(JSON.stringify(m)).toContain('Northwind Data statement, November');
  });

  it('workflow, skill and document picks never wait for the model', () => {
    expect(chat.needsModelReply({ text: 'hi' })).toBe(true);
    expect(chat.needsModelReply({ workflowId: 'nda' })).toBe(false);
    expect(chat.needsModelReply({ text: 'Email the vendor' })).toBe(false);
    expect(chat.needsModelReply({ text: 'How do I use you for vendor invoices?' })).toBe(false);
  });
});
