// The new-chat page's line under "What's next?". Until run 93 it said "Yesterday's Halden instruction change went to
// Treasury." from Wednesday whenever a Halden chat existed, even when nothing had gone to Treasury, and "Last time you
// ran Daily cash breaks on the Northbridge Custody statement." whenever a Northbridge chat existed, whatever came after.
import { describe, it, expect, beforeEach } from 'vitest';
import { asc, and, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { runNight } from '@/lib/night';
import { acceptProposal } from '@/lib/night/proposals';
import { workflowNames } from '@/lib/queries';
import { EMPTY_CHAT_DEFAULT, emptyChatLine, lastWorkFor } from '@/lib/chat/empty-line';

describe('emptyChatLine', () => {
  it('says what the latest work was', () => {
    expect(emptyChatLine(null)).toBe(EMPTY_CHAT_DEFAULT);
    expect(emptyChatLine({ kind: 'treasury', at: 1 })).toBe('Halden\u2019s changed settlement instructions went to Treasury to verify.');
    expect(emptyChatLine({ kind: 'run', at: 1, workflow: 'Daily cash breaks', title: 'Northbridge Custody statement', finished: true })).toBe('Last time you ran Daily cash breaks on the Northbridge Custody statement.');
    expect(emptyChatLine({ kind: 'run', at: 1, workflow: 'Daily cash breaks', title: 'Halden Prime statement', finished: false })).toBe('Daily cash breaks on the Halden Prime statement isn\u2019t finished yet.');
    expect(emptyChatLine({ kind: 'run', at: 1, workflow: 'Position breaks', title: null, finished: true })).toBe('Last time you ran Position breaks.');
  });
});

let db: Db;
beforeEach(async () => {
  const p = drizzle(new PGlite(), { schema });
  await migrate(p, { migrationsFolder: 'drizzle' });
  db = p as unknown as Db;
  await seed(db);
});
const last = async (id: string, kind: string) => (await db.select().from(schema.chatMessages).where(and(eq(schema.chatMessages.chatId, id), eq(schema.chatMessages.kind, kind))).orderBy(asc(schema.chatMessages.id))).pop()!;
const line = async (personaId = 'sarah') => emptyChatLine(await lastWorkFor(db, personaId, await workflowNames(db)));

async function monday() {
  const m = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
  expect(await line()).toBe('Daily cash breaks on the Northbridge Custody statement isn\u2019t finished yet.');
  await chat.submitForm(db, 'sarah', m, (await last(m, 'form')).id);
  await chat.acceptReview(db, 'sarah', m, (await last(m, 'review')).id);
  await runNight(db);
  return m;
}
async function halden(flag: boolean) {
  const id = (await chat.openTask(db, 'sarah', 1, 'in-corv'))!;
  await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
  const rv = await last(id, 'review');
  if (flag) await chat.flagFinding(db, 'sarah', id, rv.id, 'ssi', 'Should have escalated');
  else await chat.setFindingStatus(db, 'sarah', id, rv.id, 'fx', 'red');
  await chat.acceptReview(db, 'sarah', id, rv.id);
  return id;
}
const acceptFix = async () => {
  const [fix] = await db.select().from(schema.proposals).where(and(eq(schema.proposals.personaId, 'sarah'), eq(schema.proposals.kind, 'skill_change')));
  return acceptProposal(db, 'sarah', fix.id);
};

describe('lastWorkFor', () => {
  it('nothing run yet: the default, for everyone (seeded chats have no run)', async () => {
    expect(await line('sarah')).toBe(EMPTY_CHAT_DEFAULT);
    expect(await line('mike')).toBe(EMPTY_CHAT_DEFAULT);
    expect(await line('alex')).toBe(EMPTY_CHAT_DEFAULT);
  });

  it('the story: Northbridge, then Halden, then the fix sends the instruction change to Treasury', async () => {
    const m = await monday();
    // Accepted, and the custodian query waits for her OK: the run isn't done (the workflow page counts it as needing her too).
    expect(await line()).toBe('Daily cash breaks on the Northbridge Custody statement isn\u2019t finished yet.');
    await chat.emailVendor(db, 'sarah', m); // the draft shown: the run is done
    expect(await line()).toBe('Last time you ran Daily cash breaks on the Northbridge Custody statement.');
    await halden(true);
    expect(await line()).toBe('Daily cash breaks on the Halden Prime statement isn\u2019t finished yet.');
    await runNight(db);
    await acceptFix();
    expect(await line()).toBe('Halden\u2019s changed settlement instructions went to Treasury to verify.');
    expect(await line('mike')).toBe(EMPTY_CHAT_DEFAULT);
  });

  it('a Halden chat with no Treasury handoff (only the FX edit) never says it went to Treasury', async () => {
    await monday();
    await halden(false);
    await runNight(db);
    await acceptFix();
    expect(await line()).not.toContain('Treasury');
  });

  it('Halden opened and left on its questions: not finished, not Treasury', async () => {
    await monday();
    await chat.openTask(db, 'sarah', 1, 'in-corv');
    expect(await line()).toBe('Daily cash breaks on the Halden Prime statement isn\u2019t finished yet.');
  });
});
