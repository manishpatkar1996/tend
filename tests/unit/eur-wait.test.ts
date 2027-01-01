import { describe, it, expect, beforeEach } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { acceptProposal } from '@/lib/night/proposals';
import { ruleToSuggest, settleEurSuggestion, waitsForEur } from '@/lib/eur-wait';

// Three ways to make Daily cash breaks wait for the late EUR statement: the night's suggestion (w-ts), the 07:30 input
// rule, and the wrap-up's "Make it required". Whichever Sarah uses first, the workflow page stops offering the others.
let db: Db;
beforeEach(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const nda = async () => (await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'nda')))[0];
const wTs = async () => (await db.select().from(schema.proposals).where(eq(schema.proposals.id, 'w-ts')))[0];
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
async function haldenChat() {
  const c = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane', text: 'Check this' });
  await chat.submitForm(db, 'sarah', c, (await msgs(c)).find((m) => m.kind === 'form')!.id);
  return c;
}

describe('waiting for the EUR statement', () => {
  it('the seeded workflow doesn\u2019t wait yet: Wednesday offers the rule to Sarah, and the suggestion is open', async () => {
    const w = await nda();
    expect(waitsForEur(w)).toBeNull();
    expect(ruleToSuggest(w, true, 2)).toMatch(/^Wait until 07:30 for the EUR statement/);
    expect(ruleToSuggest(w, true, 1)).toBeNull();
    expect(ruleToSuggest(w, false, 2)).toBeNull();
    expect((await wTs()).status).toBe('open');
  });

  it('accepting the night\u2019s suggestion stops Settings and Lantern offering the 07:30 rule', async () => {
    await acceptProposal(db, 'sarah', 'w-ts');
    const w = await nda();
    expect(waitsForEur(w)).toBe('required');
    expect(ruleToSuggest(w, true, 2)).toBeNull();
  });

  it('the 07:30 rule added from Lantern settles the suggestion as already on', async () => {
    const c = await haldenChat();
    const l = (await msgs(c)).find((m) => m.kind === 'lantern' && (m.payload as { todo: { action?: string }[] }).todo.some((x) => x.action === 'rule'))!;
    await chat.lanternAct(db, 'sarah', c, l.id, 'rule');
    const p = await wTs();
    expect(p.status).toBe('accepted');
    expect(p.result).toBe('Already on: your 07:30 input rule waits for the EUR statement.');
    expect(ruleToSuggest(await nda(), true, 2)).toBeNull();
    // Accept on the settled suggestion changes nothing.
    expect(await acceptProposal(db, 'sarah', 'w-ts')).toBeNull();
  });

  it('a 07:30 rule switched off doesn\u2019t count, and settling with nothing on leaves the suggestion open', async () => {
    const w = await nda();
    await db.update(schema.workflows).set({ inputRules: [...w.inputRules, { text: 'Wait until 07:30 for every account\u2019s statement', on: false, source: 'Added by you' }] }).where(eq(schema.workflows.id, 'nda'));
    expect(waitsForEur(await nda())).toBeNull();
    await settleEurSuggestion(db, 'sarah', 'nda');
    expect((await wTs()).status).toBe('open');
  });

  it('the wrap-up\u2019s "Make it required" settles the suggestion too', async () => {
    const c = await haldenChat();
    const review = (await msgs(c)).find((m) => m.kind === 'review')!;
    await chat.acceptReview(db, 'sarah', c, review.id);
    const wrap = (await msgs(c)).find((m) => m.kind === 'wrap')!;
    const items = (wrap.payload as { items: { k: string }[] }).items;
    const i = items.findIndex((x) => x.k === 'context');
    expect(i).toBeGreaterThanOrEqual(0);
    await chat.wrapChoice(db, 'sarah', c, wrap.id, i, 'required');
    expect(waitsForEur(await nda())).toBe('required');
    const p = await wTs();
    expect(p.status).toBe('accepted');
    expect(p.result).toBe('Already on: the EUR statement is a required input, so Tend waits for it.');
  });
});
