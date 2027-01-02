import { describe, it, expect, beforeAll } from 'vitest';
import { eq, and } from 'drizzle-orm';
import * as schema from '@/db/schema';
import type { Db } from '@/db/client';
import { weekFor, workflowsWithSteps } from '@/lib/queries';
import { countWeek, coverage, progress, reviewedRuns } from '@/lib/stats';
import * as chat from '@/lib/chat/service';
import { freshDb } from './fresh-db';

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

describe('reviewedRuns', () => {
  it('keeps runs someone accepted, changed or flagged, and nothing else', () => {
    const rows = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
    expect(reviewedRuns(rows, [{ runId: 1, type: 'accept' }, { runId: 2, type: 'edit' }, { runId: 2, type: 'flag' }, { runId: 3, type: 'pin' }, { runId: null, type: 'accept' }])).toEqual([{ id: 1 }, { id: 2 }]);
    expect(reviewedRuns(rows, [])).toEqual([]);
  });
});

// Setup's "Try this morning's statement" (and Run workflow) starts a run that waits on two questions. Until run 106
// that alone added 6 minutes with Tend and a tenth of Daily cash breaks' ring, with nothing matched.
describe('weekFor with a statement started but not reviewed', () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
  });
  const last = async (id: string, kind: string) => (await db.select().from(schema.chatMessages).where(and(eq(schema.chatMessages.chatId, id), eq(schema.chatMessages.kind, kind)))).pop()!;

  it('counts the run once she accepts the review, not when it starts or waits for review', async () => {
    const wfs = await workflowsWithSteps(db, 'sarah');
    const nda = wfs.find((w) => w.id === 'nda')!;
    const before = await weekFor(db, 'sarah');
    const id = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    expect(await weekFor(db, 'sarah')).toEqual(before);
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    expect(await weekFor(db, 'sarah')).toEqual(before);
    expect(progress({ persona: 'sarah', day: 0, week: await weekFor(db, 'sarah'), workflows: wfs, fixes: 0 }).minutes).toBe(progress({ persona: 'sarah', day: 0, week: before, workflows: wfs, fixes: 0 }).minutes);
    await chat.acceptReview(db, 'sarah', id, (await last(id, 'review')).id);
    const after = await weekFor(db, 'sarah');
    expect(after.statementRuns).toBe(before.statementRuns + 1);
    expect(coverage(nda, after)[0]).toBe(coverage(nda, before)[0] + 1);
  });
});

describe('weekFor with single skills\u2019 answers', () => {
  let db: Db;
  beforeAll(async () => {
    db = await freshDb();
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
