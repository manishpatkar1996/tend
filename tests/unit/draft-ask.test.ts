import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { replyToChat } from '@/lib/chat/reply';

// "Draft the custodian query" typed in a chat used to go to the draft step whatever the run's state, and to nothing at all
// when the draft wasn't ready (before the match, before Accept, already shown, no run): her message sat there with no
// answer under it. Now the draft shows only when it's ready, and every other ask gets an answer.
let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const drafts = async (id: string) => (await msgs(id)).filter((m) => m.kind === 'draft').length;
/** Sends the message and returns the answer's text, or null when nothing answered it. */
const askIn = async (id: string, text: string, who = 'mike') => {
  await chat.sendInChat(db, who, 0, id, { text });
  const r = await replyToChat(db, who, id);
  return r ? (r.payload as { text: string }).text : null;
};

describe('a typed ask for the custodian query', () => {
  it('goes to the model unless the draft is ready', () => {
    expect(chat.needsModelReply({ text: 'Draft a custodian query' })).toBe(true);
    expect(chat.DRAFT_ASK.test('Can you draft the query now?')).toBe(true);
    expect(chat.DRAFT_ASK.test('Draft the custodian query')).toBe(true);
    expect(chat.DRAFT_ASK.test('Why is the wire open?')).toBe(false);
  });

  it('is answered before the match and before Accept, shows the draft after, and says so once it\u2019s shown', async () => {
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    expect(await chat.draftReady(db, id)).toBe(false);
    expect(await askIn(id, 'Draft the custodian query')).toBe('Not yet: nothing is matched. Answer the questions above and press Match the statement. Once you\u2019ve reviewed the lines and pressed Accept, Tend drafts a query for anything still open.');

    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    expect(await askIn(id, 'Can you draft the query now?')).toBe('After you accept the review. Check the lines, press Accept, then Draft a custodian query writes it for the open line:\n- Wires (line 8): No expected receipt in the ledger for this wire. Ask Northbridge who sent it.');
    expect(await askIn(id, 'Which lines need a query?')).toMatch(/^One line is open, because Tend couldn\u2019t match it to the ledger:\n- Wires \(line 8\)/);
    expect(await drafts(id)).toBe(0);

    await chat.acceptReview(db, 'mike', id, (await last(id, 'review')).id);
    expect(await chat.draftReady(db, id)).toBe(true);
    // Ready: the typed ask shows the draft, as the button does, and the model isn't asked as well.
    await chat.sendInChat(db, 'mike', 0, id, { text: 'Can you draft the query now?' });
    expect(await drafts(id)).toBe(1);
    expect((await last(id, 'draft')).payload).toMatchObject({ who: 'Northbridge Custody' });
    expect(await replyToChat(db, 'mike', id)).toBeNull();
    expect(await chat.draftReady(db, id)).toBe(false);

    expect(await askIn(id, 'Draft the custodian query')).toBe('The custodian query is drafted above. Send it from your email: Tend drafts, it never sends.');
    expect(await drafts(id)).toBe(1);
  });

  it('beside a single skill\u2019s answer points at its Next step, and with no run says how to get one', async () => {
    const pos = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    expect(await askIn(pos, 'Draft the custodian query', 'sarah')).toBe('Press Next: Draft a custodian query under the answer: it drafts from what the answer found.');
    const none = await chat.startChat(db, 'sarah', 0, { text: 'Write the custodian query' });
    expect((await replyToChat(db, 'sarah', none))?.payload).toMatchObject({ text: 'Attach the custodian\u2019s statement with + and Daily cash breaks matches it. Once you accept the review, Tend drafts a query for anything still open.' });
  });
});
