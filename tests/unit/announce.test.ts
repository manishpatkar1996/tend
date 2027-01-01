import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { announceAdded, type AnnounceNames } from '@/lib/chat/announce';

// Cards the chat adds after a button press (the review, the saved answer, the draft, a Lantern that opens by itself) were
// silent to a screen reader: focus moved on to the next button and nothing said what had appeared. Each step now reads
// one line for what it added, from the real cards the chat service writes.
let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const names = (streamed = false): AnnounceNames => ({
  who: (id) => ({ larkspur: 'Northbridge Custody', corvane: 'Halden Prime' } as Record<string, string>)[id],
  skill: (id) => ({ markup: 'Match position breaks', reply: 'Draft a custodian query' } as Record<string, string>)[id],
  streamed,
});
/** Runs a step and returns what a screen reader hears for the cards it added. */
async function step(id: string, f: () => Promise<unknown>, streamed = false) {
  const before = new Set((await msgs(id)).map((m) => m.id));
  await f();
  return announceAdded((await msgs(id)).filter((m) => !before.has(m.id)), names(streamed));
}

describe('what the chat reads out when it adds cards', () => {
  it('Northbridge: the questions, the review with its counts, the saved answer and the draft', async () => {
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    const opened = announceAdded(await msgs(id), names());
    expect(opened).toContain('Checking the inputs.');
    expect(opened).toContain('Two quick questions before I match it.');

    const form = (await msgs(id)).find((m) => m.kind === 'form')!;
    expect(await step(id, () => chat.submitForm(db, 'mike', id, form.id))).toMatch(/^Northbridge Custody statement is matched: 9 matched, 2 explained, 1 open\. It waits for your review\./);

    const review = (await msgs(id)).find((m) => m.kind === 'review')!;
    expect(await step(id, () => chat.acceptReview(db, 'mike', id, review.id))).toContain('What I took from this chat: Nothing needed changing. Saved as an answer');

    expect(await step(id, () => chat.emailVendor(db, 'mike', id))).toContain('Draft query to Northbridge Custody. Not sent.');
  });

  it('Halden: the Lantern that opens by itself on the missing EUR statement is read with the review', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { documentId: 'corvane', text: 'Check this' });
    const form = (await msgs(id)).find((m) => m.kind === 'form')!;
    const said = await step(id, () => chat.submitForm(db, 'sarah', id, form.id));
    expect(said).toMatch(/^Halden Prime statement is matched: /);
    expect(said).toContain('Lantern opened beside the chat. This run got stuck. The EUR statement hadn\u2019t arrived');
    // Opened again by hand, Lantern takes focus and is read as it opens: nothing more to say.
    const lan = (await msgs(id)).find((m) => m.kind === 'lantern')!;
    await chat.lanternAct(db, 'sarah', id, lan.id, 'close');
    expect(await step(id, () => chat.askLantern(db, 'sarah', id, null))).not.toContain('Lantern');
  });

  it('a single skill\u2019s answer says which skill answered and what to do', async () => {
    const id = await chat.openTask(db, 'sarah', 0, 'in-bw');
    const said = announceAdded(await msgs(id!), names());
    expect(said).toContain('Match position breaks answered: Northbridge positions, Fund A. Accept it, or mark it Not right.');
    const card = (await msgs(id!)).find((m) => m.kind === 'canned')!;
    // Accepting changes the card in place: nothing new to read.
    expect(await step(id!, () => chat.acceptCanned(db, 'sarah', id!, card.id))).toBe('');
  });

  it('a streamed answer isn\u2019t read twice, a fixed one is, and an error is left to its alert', () => {
    const a = { kind: 'assistant', payload: { text: 'Nothing to clear. All 12 lines matched.' } };
    expect(announceAdded([a], names(true))).toBe('');
    expect(announceAdded([a], names(false))).toBe('Nothing to clear.');
    expect(announceAdded([{ kind: 'assistant', payload: { text: 'The model didn\u2019t answer.', error: true } }], names())).toBe('');
    expect(announceAdded([{ kind: 'user', payload: { text: 'hi' } }], names())).toBe('');
  });
});
