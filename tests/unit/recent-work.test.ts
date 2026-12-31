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
import { recentRunsFor, answerAsWork } from '@/lib/ai/tools';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const cards = async (id: string) => (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id))).filter((m) => m.kind === 'canned');
const list = async (persona: string, vendor?: string) => {
  const r = await recentRunsFor(db, persona, vendor);
  if (!Array.isArray(r)) throw new Error(`no work: ${JSON.stringify(r)}`);
  return r;
};

describe('recent work includes the answers a single skill gave', () => {
  it('a position file answered on Monday is the newest work, with its skill and whether she answered it', async () => {
    const before = await list('sarah');
    expect(before.some((x) => x.skill)).toBe(false); // nothing answered yet: only the seeded runs
    const pos = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    let r = await list('sarah');
    expect(r[0]).toMatchObject({ title: 'Northbridge positions, Fund A', when: 'Monday', status: 'waiting for your review', outcome: null });
    expect(r[0].skill).toMatch(/^Match position breaks \(a single skill/);
    expect(r[0].result).toMatch(/^The file lists 86 positions\. 84 match the books\. Two don\u2019t: Larch Mining/);
    expect(r[0].result).toMatch(/Corvid Bank bonds: Northbridge shows \$2,000,000, we show \$1,500,000\. Ask for the trade that added \$500,000\.$/); // both breaks, not cut short
    expect(r[1].title).toBe(before[0].title); // the seeded history follows, in its old order

    await chat.acceptCanned(db, 'sarah', pos, (await cards(pos))[0].id);
    await chat.cannedNext(db, 'sarah', pos, 'reply');
    await chat.rejectCanned(db, 'sarah', pos, (await cards(pos))[1].id);
    r = await list('sarah');
    expect(r.slice(0, 2).map((x) => [x.title, x.status])).toEqual([['Draft query to Northbridge', 'marked not right'], ['Northbridge positions, Fund A', 'accepted']]);
    expect(r[0].result).toBe('Drafted; you marked it not right, so don\u2019t send it as it is.');

    // Asked in the chat, the mock reads them with the tool, as the live model would.
    await chat.sendInChat(db, 'sarah', 0, pos, { text: 'What did my last runs find?' });
    const a = (await replyToChat(db, 'sarah', pos))!.payload as { text: string; tools?: string[] };
    expect(a.tools).toEqual(['Read your recent runs']);
    expect(a.text).toMatch(/^Your last 3 runs and answers, newest first:\n- Draft query to Northbridge \(Monday, Draft a custodian query\): Drafted; you marked it not right/);
    expect(a.text).toContain('\n- Northbridge positions, Fund A (Monday, Match position breaks): The file lists 86 positions.');
    expect(a.text).toContain('You accepted it.');
    expect(a.text).not.toContain('null');
  });

  it('only her own answers, filtered by name like runs', async () => {
    expect(await recentRunsFor(db, 'mike')).toEqual({ result: 'No runs yet.' }); // Mike has run nothing: Sarah's answer isn't his
    expect((await list('sarah', 'Halden')).some((x) => x.skill)).toBe(false);
    expect((await list('sarah', 'Northbridge')).filter((x) => x.skill).length).toBe(2);
  });

  it('an answer marked not right says so before what it said; an unknown answer is left out', () => {
    const w = answerAsWork({ key: 'ndaClean', wrong: true }, 3, { nda: 'Match and explain cash breaks' });
    expect(w).toMatchObject({ title: 'Halden Prime: Fund A cash statement', status: 'marked not right', when: 'Thursday' });
    expect(w!.result).toMatch(/^You marked this answer not right: check it against the source\. It said: All 12 lines matched/);
    expect(answerAsWork({ key: 'nope' }, 0, {})).toBeNull();
  });
});
