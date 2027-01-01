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

// Where each kind of question goes, as one table: Lantern answers how-to questions about Tend from fixed topics
// (in production too, without the model); everything else goes to the chat model, which calls a tool when it needs one.
// A change to the topic patterns that moves a question shows up here as a one-line diff.
const LANTERN: [string, string | null][] = [
  ['How do I add a rule so it waits for statements?', 'rules'],
  ['How do I stop it waiting for the EUR statement?', 'rules'],
  ['Can I turn off the 07:30 rule?', 'rules'],
  ['How do I undo a fix?', 'undo'],
  ['Where can I see the fixes?', 'undo'],
  ['How do I teach it the dividend rule?', 'improve'],
  ['How can it run on its own?', 'autonomy'],
  ['Where can I see what Tend knows about me?', 'memory'],
  ['How do I connect the fund ledger?', 'access'],
  ['How do I share a skill with a colleague?', 'share'],
  ['How do I create a workflow from an SOP?', 'create'],
  ['How do I run the workflow on a statement?', 'run'],
  // How Tend decides, and whether to trust it: not how to run work or make it better (run 87).
  ['How does Tend decide a match?', 'checks'],
  ['How can I trust the match?', 'checks'],
  ['How do I know the match is right?', 'checks'],
  ['How does the skill decide what is a break?', 'checks'],
  ['How does it know which ledger account to use?', 'access'],
  ['How do I correct a match?', 'improve'],
  ['How does the 07:30 rule work?', 'rules'],
  ['How do I feature a skill for Operations?', 'share'],
  // Not about using Tend: the model answers these.
  ['Where is the Halden statement?', null],
  ['How do I calculate FX timing differences?', null],
  ['Why is the wire open?', null],
  ['What did my last runs find?', null],
  // Clearing or booking in the ledger is her work in the ledger system, not connecting it.
  ['How do I clear the breaks in the ledger?', null],
  ['How do I book the corporate action in the ledger?', null],
];

describe('question routing', () => {
  it.each(LANTERN)('%s → %s', (q, topic) => {
    const lantern = chat.HOW_TO.test(q) ? chat.howTo(q, 'nda') : null;
    expect(lantern?.topic ?? null).toBe(topic);
  });

  let db: Db;
  beforeAll(async () => {
    const pdb = drizzle(new PGlite(), { schema });
    await migrate(pdb, { migrationsFolder: 'drizzle' });
    db = pdb as unknown as Db;
    await seed(db);
  });
  const lastOf = async (id: string, kind: string) => (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id))).filter((m) => m.kind === kind).pop();

  it('in mock mode the model calls the tool the live model would: runs, memory, or none', async () => {
    const id = await chat.startChat(db, 'mike', 0, { text: 'hello' });
    await replyToChat(db, 'mike', id);
    const ask = async (text: string) => {
      await chat.sendInChat(db, 'mike', 0, id, { text });
      return (await replyToChat(db, 'mike', id))!.payload as { text: string; tools?: string[]; memory?: unknown[] };
    };
    expect((await ask('What did my last runs find?')).tools).toEqual(['Read your recent runs']);
    expect((await ask('remember that I prefer short answers')).memory).toHaveLength(1);
    expect((await ask('What can Tend do for cash breaks?')).tools).toBeUndefined();
  });

  it('a how-to question opens Lantern and gets no model reply on top', async () => {
    const id = await chat.startChat(db, 'mike', 0, { text: 'How do I undo a fix?' });
    expect((await lastOf(id, 'lantern'))?.payload).toMatchObject({ trigger: 'how_to', topic: 'undo' });
    expect(await replyToChat(db, 'mike', id)).toBeNull();
  });
});
