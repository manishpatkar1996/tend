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
import type { ReviewPayload } from '@/lib/chat/service';
import { replyToChat, chatMessagesFor, mockReply } from '@/lib/chat/reply';
import { recentRunsFor } from '@/lib/ai/tools';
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
    expect(chat.needsModelReply({ text: 'Draft a custodian query' })).toBe(true);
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
  it('a run with nothing open is asked about its explained lines, not open ones', () => {
    const base = { hasReview: true, accepted: false, drafted: false, hasDoc: true, lastAnswer: '' };
    expect(suggestionsFor({ ...base, open: 0, explained: 3 })).toEqual(['What still needs my decision?', 'What was explained, and why?']);
    expect(suggestionsFor({ ...base, accepted: true, open: 0, explained: 3 })).toEqual(['What was explained, and why?', 'Summarise where this stands']);
    expect(suggestionsFor({ ...base, open: 0, explained: 0 })).toEqual(['What still needs my decision?', 'Summarise where this stands']);
    expect(suggestionsFor({ ...base, accepted: true, open: 1, explained: 2 })).toEqual(['What\u2019s still open?', 'Who should I query about it?']);
  });
  it('mock mode answers every suggested question: explained lines, recent runs (with the tool), what Tend does', async () => {
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'corvane' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    const askIn = async (chatId: string, text: string) => { await chat.sendInChat(db, 'mike', 0, chatId, { text }); return (await replyToChat(db, 'mike', chatId))!.payload as { text: string; tools?: string[] }; };
    const ex = await askIn(id, 'What was explained, and why?');
    expect(ex.text).toMatch(/^(One line is|\d+ lines are) explained[\s\S]*\(line \d+\)/);
    const fresh = await chat.startChat(db, 'mike', 0, { text: 'hello there' });
    await replyToChat(db, 'mike', fresh);
    const runs = await askIn(fresh, 'What did my last runs find?');
    expect(runs.text).toMatch(/^Your last (run|\d runs), newest first:\n- Halden Prime/);
    expect(runs.text).not.toContain('null');
    expect(runs.tools).toEqual(['Read your recent runs']);
    expect((await askIn(fresh, 'What can Tend do for cash breaks?')).text).toContain('the Daily cash breaks workflow does the morning\u2019s matching');
  });
  it('recent runs come newest first: runs made in the demo, then the seeded history by its label', async () => {
    const r = await recentRunsFor(db, 'sarah');
    if (!Array.isArray(r)) throw new Error('no runs');
    const at = (title: string) => r.findIndex((x) => x.title === title);
    expect(at('Northbridge statement, Friday')).toBeLessThan(at('Halden statement, Thursday'));
    expect(r[0].when).toMatch(/^(Monday|Tuesday|Wednesday|Thursday)$/); // Sarah's Halden run from the test above
    expect(r.find((x) => x.title === 'Halden FX trade, 2 December')?.result ?? 'Halden FX trade not in the first six').not.toContain('Dec Accepted');
  });
  it('mock answers for a document, the workflow that fits it, and what comes after the query', () => {
    const doc = { title: 'Fund A cash statement from Halden Prime, 8 December 2026', who: 'Halden Prime', kind: 'statement', lines: [[1, 'Account', 'Fund A EUR'], [2, 'Opening balance', 'EUR 1,000.00']] as [number, string, string][] };
    const base = { title: 'Halden Prime statement', hasDraft: false, workflowStarted: false, doc, workflows: ['Daily cash breaks', 'Corporate action breaks'] };
    expect(mockReply('What does this statement show?', base)).toMatch(/^Fund A cash statement from Halden Prime, 8 December 2026\. It has 2 lines:\n- Line 1, Account: Fund A EUR/);
    expect(mockReply('Which workflow fits this?', base)).toMatch(/^Daily cash breaks\. It gathers the inputs, matches Halden Prime\u2019s statement/);
    expect(mockReply('Which workflow fits this?', { ...base, doc: { ...doc, kind: 'corporate_action' }, notice: { skill: null } })).toMatch(/^Corporate action breaks, but no skill does its match step yet/);
    expect(mockReply('Which workflow fits this?', { ...base, doc: { ...doc, kind: 'corporate_action' }, notice: { skill: 'Match corporate action breaks' } })).toMatch(/^Corporate action breaks, and Match corporate action breaks now does its match step/);
    expect(mockReply('Which workflow fits this?', { ...base, doc: { ...doc, kind: 'corporate_action' }, workflows: ['Daily cash breaks'] })).toMatch(/^None of your workflows handles corporate action notices yet/);
    expect(mockReply('What do I do after sending the query?', { ...base, who: 'Northbridge Custody' })).toMatch(/^Send it from your email: Tend drafts, it never sends\. When Northbridge Custody replies/);
  });
  it('clearing or booking in the ledger is answered as her work in the ledger system, from the review', () => {
    const doc = { title: 'Halden Prime statement', who: 'Halden Prime', kind: 'statement', lines: [] as [number, string, string][] };
    const f = (check: string, status: 'fine' | 'amber' | 'red') => ({ check, status, note: 'n', quote: 'q', name: check, line: 1 });
    const review = { runId: 1, docId: 'corvane', findings: [f('a', 'fine'), f('b', 'amber'), f('c', 'red'), f('d', 'red')], edits: {}, flags: {}, accepted: false } as never;
    const base = { title: 'Halden Prime statement', who: 'Halden Prime', hasDraft: false, workflowStarted: false, doc };
    expect(mockReply('How do I clear the breaks in the ledger?', base)).toBe('In your ledger system, once a break is matched or explained: Tend reads the ledger but never writes to it, so clearing is yours.');
    expect(mockReply('How do I clear the breaks in the ledger?', { ...base, review })).toBe('In your ledger system: Tend reads the ledger but never writes to it, so clearing is yours. Clear the matched and explained lines from the review, and keep the 2 open lines until Halden Prime answers your query. Accept the review first, so what you clear is what you checked.');
    expect(mockReply('When do I post it to the ledger?', { ...base, hasDraft: true, review: { ...(review as object), accepted: true } as never })).toMatch(/keep the 2 open lines until Halden Prime answers the query above\.$/);
    expect(mockReply('How do I book this in the ledger?', { ...base, doc: { ...doc, kind: 'corporate_action' } })).toMatch(/^In your ledger system, when you\u2019re ready: Tend reads the ledger but never books anything\. Match the notice first/);
  });
  it('a notice is asked about as a notice; a chat a skill answered is asked about that answer', () => {
    const base = { hasReview: false, accepted: false, drafted: false, hasDoc: true, lastAnswer: '' };
    expect(suggestionsFor({ ...base, docKind: 'corporate_action' })).toEqual(['What does this notice show?', 'Which workflow fits this?']);
    expect(suggestionsFor({ ...base, docKind: 'statement' })).toEqual(['What does this statement show?', 'Which workflow fits this?']);
    expect(suggestionsFor({ ...base, hasDoc: false, answered: true })).toEqual(['Summarise where this stands', 'What did my last runs find?']);
    expect(suggestionsFor({ ...base, hasDoc: false })).toEqual(['What can Tend do for cash breaks?', 'What did my last runs find?']);
  });
  it('mock summaries name the real next step: a skill’s answer, a draft, a corporate action, a run with nothing open', async () => {
    const pos = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    const askIn = async (chatId: string, text: string, day = 0) => { await chat.sendInChat(db, 'sarah', day, chatId, { text }); return ((await replyToChat(db, 'sarah', chatId))!.payload as { text: string }).text; };
    expect(await askIn(pos, 'Summarise where this stands')).toBe('Northbridge positions, Fund A: The file lists 86 positions. 84 match the books. Two don\u2019t:\n- Larch Mining (LRCH): Northbridge shows 24,802 shares, we hold 12,401. The 2-for-1 split isn\u2019t booked yet.\n- Corvid Bank bonds: Northbridge shows $2,000,000, we show $1,500,000. Ask for the trade that added $500,000.\n\nNext: Draft a custodian query.');
    await chat.cannedNext(db, 'sarah', pos, 'reply');
    expect(await askIn(pos, 'Where are we?')).toBe('Draft query to Northbridge is ready. Send it from your email: Tend drafts, it never sends.');

    const lic = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    await chat.forkCreditNote(db, 'sarah', 2, lic, (await last(lic, 'wrongskill')).id);
    await chat.checkCreditNote(db, 'sarah', 2, lic);
    expect(await askIn(lic, 'What was explained, and why?', 2)).toMatch(/^One line is explained: it differs from the ledger, and Tend found the reason on the notice:/);
    await chat.acceptReview(db, 'sarah', lic, (await last(lic, 'review')).id);
    const sum = await askIn(lic, 'Summarise where this stands', 2);
    expect(sum).toMatch(/0 open\. You accepted the review\. Next: book the corporate action in the ledger; Tend never books it\.$/);
    expect(sum).not.toContain('custodian query');

    const clean = await chat.startChat(db, 'mike', 0, { documentId: 'corvane' });
    await chat.submitForm(db, 'mike', clean, (await last(clean, 'form')).id);
    const rv = await last(clean, 'review');
    const p = rv.payload as unknown as ReviewPayload;
    for (const f of p.findings) if (f.status === 'red') await chat.setFindingStatus(db, 'mike', clean, rv.id, f.check, 'amber');
    await chat.acceptReview(db, 'mike', clean, rv.id);
    await chat.sendInChat(db, 'mike', 0, clean, { text: 'Summarise where this stands' });
    const cleanSum = ((await replyToChat(db, 'mike', clean))!.payload as { text: string }).text;
    expect(cleanSum).toMatch(/ 0 open\. You accepted the review\. Nothing is open, so there\u2019s nothing to query\.$/);
  });
  it('an answer marked not right is never summed up as correct: no next step, and a draft isn\u2019t ready to send', async () => {
    const askIn = async (chatId: string, text: string) => { await chat.sendInChat(db, 'sarah', 3, chatId, { text }); return ((await replyToChat(db, 'sarah', chatId))!.payload as { text: string }).text; };
    const match = (await chat.openTask(db, 'sarah', 3, 'rd-sab'))!;
    await chat.rejectCanned(db, 'sarah', match, (await last(match, 'canned')).id);
    const m = await askIn(match, 'Summarise where this stands');
    expect(m).toBe('You marked this answer as not right, so check it against the source yourself before you clear anything. Tonight\u2019s run looks at what was wrong.');
    expect(m).not.toContain('Nothing to clear');
    const nudge = (await chat.openTask(db, 'sarah', 3, 'w-nw'))!;
    await chat.rejectCanned(db, 'sarah', nudge, (await last(nudge, 'canned')).id);
    const d = await askIn(nudge, 'Where are we?');
    expect(d).toBe('You marked this draft as not right, so don\u2019t send it as it is: edit it in your email first. Tonight\u2019s run looks at what was wrong.');
    expect(d).not.toContain('is ready');
  });
  it('"lines 4 and 7" in a reply links each line on its own', () => {
    const html = renderToStaticMarkup(createElement(RichText, { text: 'See lines 4 and 7, and line 8.', openLine: () => {} }));
    expect(html.match(/<button[^>]*>[^<]*<\/button>/g)?.map((b) => b.replace(/<[^>]+>/g, ''))).toEqual(['lines 4', '7', 'line 8']);
    expect(html.replace(/<[^>]+>/g, '')).toBe('See lines 4 and 7, and line 8.');
    expect(renderToStaticMarkup(createElement(RichText, { text: 'lines 4 and 7' }))).toBe('<p>lines 4 and 7</p>');
  });

});
