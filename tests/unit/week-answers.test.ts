import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq, and } from 'drizzle-orm';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import { weekFor, workflowsWithSteps } from '@/lib/queries';
import { countWeek, coverage, progress } from '@/lib/stats';
import * as chat from '@/lib/chat/service';

// Most of Today is answered by a single skill with no run (the position file, Priya's question, the matches Tend made
// on its own). Accepting one is work done with Tend, so Home's progress and map count it.
describe('countWeek', () => {
  it('counts accepted answers under their skill, and a cash statement match as a statement run', () => {
    const w = countWeek([{ workflowId: 'nda', skillId: null, documentId: 'larkspur' }], [{ skillId: 'markup', ok: true }, { skillId: 'nda', ok: true }, { skillId: 'clause', ok: false }, { skillId: 'clause', ok: false, wrong: true }]);
    expect(w.statementRuns).toBe(2);
    expect(w.skillRuns).toEqual({ markup: 1 });
  });
  it('counts runs as before when there are no answers', () => {
    expect(countWeek([{ workflowId: null, skillId: 'reply', documentId: null }, { workflowId: 'lic', skillId: null, documentId: 'license' }])).toEqual({ statementRuns: 0, skillRuns: { reply: 1 }, workflowRuns: { lic: 1 } });
  });
});

describe('weekFor with single skills\u2019 answers', () => {
  let db: Db;
  beforeAll(async () => {
    const pdb = drizzle(new PGlite(), { schema });
    await migrate(pdb, { migrationsFolder: 'drizzle' });
    db = pdb as unknown as Db;
    await seed(db);
  });
  const cannedIn = async (chatId: string) => (await db.select().from(schema.chatMessages).where(and(eq(schema.chatMessages.chatId, chatId), eq(schema.chatMessages.kind, 'canned'))))[0];

  it('moves Position breaks and Questions from the desk once she accepts the answers, not before, and not for Not right', async () => {
    const wfs = await workflowsWithSteps(db, 'sarah');
    const stmt = wfs.find((w) => w.id === 'stmt')!;
    const payq = wfs.find((w) => w.id === 'payq')!;
    const before = await weekFor(db, 'sarah');
    const progBefore = progress({ persona: 'sarah', day: 0, week: before, workflows: wfs, fixes: 0 });

    const pos = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    const priya = (await chat.openTask(db, 'sarah', 0, 'msg-priya'))!;
    // Opened but not answered yet: nothing counts.
    expect(await weekFor(db, 'sarah')).toEqual(before);

    await chat.acceptCanned(db, 'sarah', pos, (await cannedIn(pos)).id);
    await chat.rejectCanned(db, 'sarah', priya, (await cannedIn(priya)).id);
    const after = await weekFor(db, 'sarah');
    expect(coverage(stmt, after)[0]).toBe(coverage(stmt, before)[0] + 1);
    // Not right means she did it by hand.
    expect(coverage(payq, after)).toEqual(coverage(payq, before));
    const progAfter = progress({ persona: 'sarah', day: 0, week: after, workflows: wfs, fixes: 0 });
    expect(progAfter.inUse).toBe(progBefore.inUse + 1);
    expect(progAfter.minutes).toBeGreaterThan(progBefore.minutes);
    // Mike's week doesn't see Sarah's answers.
    expect((await weekFor(db, 'mike')).skillRuns.markup ?? 0).toBe(0);
  });
});
