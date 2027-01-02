// "What did Tend learn this week?" from Home. Until run 95 a chat with no skill had nothing to read (readSkill needs a
// skill), so Alex, whose job is to see what the skills learned, got "I can explain the checks ..." in mock mode, and
// the live model had no tool that lists the week's changes. The skillChanges tool lists every skill's changes this
// week in the screens' words, and the mock answers from it.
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
import { readOnlyTools, skillChangesFor } from '@/lib/ai/tools';
import { runNight } from '@/lib/night';
import { acceptProposal, undoProposal } from '@/lib/night/proposals';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const last = async (id: string, kind: string) => (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id))).filter((m) => m.kind === kind).pop()!;
const fromHome = async (personaId: string, day: number, text: string) => {
  const id = await chat.startChat(db, personaId, day, { text });
  return (await replyToChat(db, personaId, id))!.payload as { text: string; tools?: string[] };
};
const Q = 'What did Tend learn this week?';

describe('what the skills learned this week, asked from Home', () => {
  it('Monday: nothing has changed this week, and the answer says so instead of the general reply', async () => {
    expect(await skillChangesFor(db)).toEqual({ changes: [], result: 'No skill has changed this week yet.' });
    const a = await fromHome('alex', 0, Q);
    expect(a.tools).toEqual(['Read this week\u2019s skill changes']);
    expect(a.text).toMatch(/^No skill has changed this week yet\./);
    expect(a.text).not.toMatch(/I can explain the checks/);
  });

  it('the live model has the same tool', async () => {
    const tools = readOnlyTools(db, 'alex');
    expect(await tools.skillChanges.execute!({}, { toolCallId: 'x', messages: [] } as never)).toEqual(await skillChangesFor(db));
  });

  it('Wednesday: the night\u2019s fix is suggested, not learned; only Sarah is told where to accept it', async () => {
    const halden = (await chat.openTask(db, 'sarah', 1, 'in-corv'))!;
    await chat.submitForm(db, 'sarah', halden, (await last(halden, 'form')).id);
    const rv = await last(halden, 'review');
    await chat.setFindingStatus(db, 'sarah', halden, rv.id, 'fx', 'red');
    await chat.flagFinding(db, 'sarah', halden, rv.id, 'ssi', 'Should have escalated');
    await chat.acceptReview(db, 'sarah', halden, rv.id);
    await runNight(db);

    const r = await skillChangesFor(db);
    expect(r.changes.length).toBeGreaterThan(0);
    expect(r.changes.every((c) => c.skill === 'Match and explain cash breaks' && c.status === 'Suggested, not live' && !c.learned)).toBe(true);
    expect(r).toHaveProperty('note');

    const alex = await fromHome('alex', 2, Q);
    expect(alex.text).toMatch(/^Nothing has gone live this week yet\. Suggested, not live yet: Match and explain cash breaks v1\.5 \(changed settlement instructions.*\), \w+day; Match and explain cash breaks v1\.4 \(FX breaks.*\), \w+day\. No run uses them until accepted\.$/);
    const sarah = await fromHome('sarah', 2, Q);
    expect(sarah.text).toMatch(/No run uses them until accepted: accept in What Tend learned on Home\.$/);
  });

  it('after Accept the fix reads as learned, and after Undo as undone', async () => {
    const fix = (await db.select().from(schema.proposals)).find((p) => p.kind === 'skill_change' && p.personaId === 'sarah')!;
    await acceptProposal(db, 'sarah', fix.id);
    let a = await fromHome('alex', 2, Q);
    expect(a.text).toMatch(/^Learned this week: Match and explain cash breaks v1\.5 \(changed settlement instructions.*\), \w+day/);
    expect(a.text).not.toMatch(/Suggested, not live/);

    await undoProposal(db, 'sarah', fix.id);
    a = await fromHome('alex', 2, Q);
    expect(a.text).toMatch(/Undone: Match and explain cash breaks v1\.5/);
    expect(a.text).not.toMatch(/Learned this week: Match and explain cash breaks v1\.5/);
  });

  it('in a chat about a statement the same words still read that chat\u2019s skill', async () => {
    const id = (await chat.openTask(db, 'mike', 0, 'm-hal'))!;
    await chat.sendInChat(db, 'mike', 0, id, { text: Q });
    const a = (await replyToChat(db, 'mike', id))!.payload as { tools?: string[] };
    expect(a.tools).not.toEqual(['Read this week\u2019s skill changes']);
  });
});
