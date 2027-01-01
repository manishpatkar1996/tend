import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { replyToChat, chatMessagesFor } from '@/lib/chat/reply';
import { suggestionsFor } from '@/components/chat-stream';

// A statement's chat before it has a review (the story's first screen, Monday 07:15): Daily cash breaks has started, read
// the statement and checked its inputs, and waits on two questions. The chat mustn't say nothing has run, or offer to start it.
let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const askIn = async (chatId: string, text: string, day = 0) => {
  await chat.sendInChat(db, 'mike', day, chatId, { text });
  return ((await replyToChat(db, 'mike', chatId))!.payload as { text: string }).text;
};

describe('the chat before the match', () => {
  it('follow-ups ask about the questions, not which workflow fits', () => {
    const base = { hasReview: false, accepted: false, drafted: false, hasDoc: true, docKind: 'statement', lastAnswer: '' };
    expect(suggestionsFor({ ...base, running: true, asking: true })).toEqual(['What does this statement show?', 'Why does Tend ask these questions?']);
    expect(suggestionsFor({ ...base, running: true, asking: true, asked: ['What does this statement show?'] })).toEqual(['Why does Tend ask these questions?', 'Summarise where this stands']);
    expect(suggestionsFor({ ...base, running: true })).toEqual(['Summarise where this stands', 'What does this statement show?']);
    // A notice before the fork has no run: it's still asked which workflow fits.
    expect(suggestionsFor({ ...base, docKind: 'corporate_action' })).toEqual(['What does this notice show?', 'Which workflow fits this?']);
  });

  it('answers say the match is waiting on her questions, as Lantern does, then follow the match', async () => {
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    const sum = await askIn(id, 'Summarise where this stands');
    expect(sum).toBe('Tend read Northbridge_FundA_USD_Cash_2026-12-07.pdf and checked its inputs. Nothing has been matched yet: it\u2019s waiting for you to confirm which fund it\u2019s for and which ledger account it goes to, then press Match the statement.');
    expect(await askIn(id, 'Why does Tend ask these questions?')).toMatch(/^Tend asks before its first match so every line is checked against the right fund and ledger account\.[\s\S]* Nothing is matched until you press Match the statement\.$/);
    expect(await askIn(id, 'Which workflow fits this?')).toBe('Daily cash breaks, and it\u2019s already running on Northbridge Custody\u2019s statement. Answer the questions above and press Match the statement: it matches every line to the fund ledger, explains each break with the line it came from, then waits for your review.');
    expect(await askIn(id, 'What does this statement show?')).toMatch(/or answer the questions above and press Match the statement to match it to the ledger\.$/);
    // The live model reads the same: nothing matched until she presses Match the statement.
    expect((await chatMessagesFor(db, id)).map((m) => m.content).join('\n')).toContain('Not answered yet: nothing has been matched. The match runs when the person confirms these and presses Match the statement.');

    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    expect(await askIn(id, 'Summarise where this stands')).toMatch(/^Northbridge Custody statement: \d+ lines matched, \d+ explained, \d+ open\. The review is waiting for you to accept it\.$/);
    expect(await askIn(id, 'Which workflow fits this?')).toBe('Daily cash breaks, and it\u2019s already running on Northbridge Custody\u2019s statement. Its review is above.');
    expect((await chatMessagesFor(db, id)).map((m) => m.content).join('\n')).toContain('Answered, so the match ran.');
  });

  it('a run stopped before the match says what it waits for', async () => {
    const [w] = await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'nda'));
    await db.update(schema.workflows).set({ inputs: w.inputs.map((x) => (/eur statement/i.test(x.name) ? { ...x, required: 'Required' } : x)) }).where(eq(schema.workflows.id, 'nda'));
    try {
      const id = await chat.startChat(db, 'mike', 1, { documentId: 'corvane' });
      await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
      expect((await msgs(id)).some((m) => m.kind === 'review')).toBe(false);
      expect(await askIn(id, 'Summarise where this stands', 1)).toBe('This run is waiting for the EUR statement before it can match.');
      expect(await askIn(id, 'Which workflow fits this?', 1)).toBe('Daily cash breaks, and it\u2019s already running on Halden Prime\u2019s statement. This run is waiting for the EUR statement before it can match.');
    } finally {
      await db.update(schema.workflows).set({ inputs: w.inputs }).where(eq(schema.workflows.id, 'nda'));
    }
  });
});
