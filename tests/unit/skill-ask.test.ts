// "Has the skill learned my fix?" Until run 91 the readSkill tool gave the model raw version statuses ("proposed" with no
// check), so a fix the night had only suggested read like one the skill had learned; and in mock mode the question got
// "I can explain the checks ..." in the very chat whose correction the fix came from.
import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { replyToChat, SKILL_ASK } from '@/lib/chat/reply';
import { readSkillFor } from '@/lib/ai/tools';
import { runNight } from '@/lib/night';
import { acceptProposal, undoProposal } from '@/lib/night/proposals';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const ask = async (personaId: string, day: number, id: string, text: string) => {
  await chat.sendInChat(db, personaId, day, id, { text });
  return (await replyToChat(db, personaId, id))!.payload as { text: string; tools?: string[] };
};
const read = async () => {
  const r = await readSkillFor(db, 'Match and explain cash breaks');
  if ('error' in r) throw new Error(r.error);
  return r;
};

describe('what a skill has learned', () => {
  it('routes only questions about learning, versions or fixes', () => {
    for (const q of ['Has the skill learned my Halden fix?', 'What changed in the skill?', 'What version is live?', 'What did Tend learn this week?']) expect(SKILL_ASK.test(q), q).toBe(true);
    for (const q of ['What still needs my decision?', 'Why is anything marked open?', 'What changed on line 6?', 'What did my last runs find?', 'Summarise where this stands']) expect(SKILL_ASK.test(q), q).toBe(false);
  });

  let halden = '';
  it('Monday: the tool gives the screens\u2019 words, and the chat answers from the skill', async () => {
    const r = await read();
    expect(r.liveVersion).toBe('v1.3');
    expect(r.history.map((v) => [v.version, v.status, v.learned])).toEqual([['v1.3', 'Live', true], ['v1.2', 'Earlier', true], ['v1.1', 'Earlier', true]]);
    expect(r).not.toHaveProperty('note');

    const id = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    await chat.acceptReview(db, 'sarah', id, (await last(id, 'review')).id);
    const a = await ask('sarah', 0, id, 'What version is live?');
    expect(a.tools).toEqual(['Read the skill']);
    expect(a.text).toBe('Match and explain cash breaks is on **v1.3**: added the duplicate-entry check. Every run uses it. Learned before that: v1.2 (dividends are matched net of withholding).');
    expect((await ask('sarah', 0, id, 'What did my last runs find?')).tools).toEqual(['Read your recent runs']);
    await runNight(db);
  });

  it('Wednesday: the night\u2019s fix reads as suggested, not learned, in the tool and in the chat it came from', async () => {
    halden = (await chat.openTask(db, 'sarah', 1, 'in-corv'))!;
    await chat.submitForm(db, 'sarah', halden, (await last(halden, 'form')).id);
    const rv = await last(halden, 'review');
    await chat.setFindingStatus(db, 'sarah', halden, rv.id, 'fx', 'red');
    await chat.flagFinding(db, 'sarah', halden, rv.id, 'ssi', 'Should have escalated');
    await chat.acceptReview(db, 'sarah', halden, rv.id);
    await runNight(db);

    const r = await read();
    expect(r.liveVersion).toBe('v1.3');
    const v15 = r.history.find((v) => v.version === 'v1.5')!;
    expect(v15).toMatchObject({ status: 'Suggested, not live', learned: false });
    expect(r.history.some((v) => v.status === 'proposed')).toBe(false);
    expect(r.note).toBe('Versions marked "Suggested, not live" are suggestions: no run uses them until they are accepted. Every run uses v1.3.');

    const a = await ask('sarah', 2, halden, 'Has the skill learned my Halden fix?');
    expect(a.tools).toEqual(['Read the skill']);
    expect(a.text).toMatch(/^Match and explain cash breaks is on \*\*v1\.3\*\*: added the duplicate-entry check\. Every run uses it\. Suggested, not live yet: v1\.5 \(changed settlement instructions: .*\); v1\.4 \(FX breaks: .*\)\. No run uses them until accepted: accept in What Tend learned on Home\./);
    expect(a.text).not.toMatch(/I can explain the checks/);
  });

  it('a colleague asking about the same skill isn\u2019t told to accept Sarah\u2019s suggestion', async () => {
    const id = await chat.startChat(db, 'mike', 2, { text: 'hello' });
    await replyToChat(db, 'mike', id);
    const a = await ask('mike', 2, id, 'What changed in Match and explain cash breaks?');
    expect(a.tools).toEqual(['Read the skill']);
    expect(a.text).toMatch(/Suggested, not live yet: v1\.5/);
    expect(a.text).toMatch(/No run uses them until accepted\./);
    expect(a.text).not.toMatch(/What Tend learned/);
  });

  it('after Accept the fix is live, and after Undo it says so', async () => {
    const fix = (await db.select().from(schema.proposals)).find((p) => p.kind === 'skill_change' && p.personaId === 'sarah')!;
    await acceptProposal(db, 'sarah', fix.id);
    let a = await ask('sarah', 2, halden, 'What version is live?');
    expect(a.text).toMatch(/^Match and explain cash breaks is on \*\*v1\.5\*\*: changed settlement instructions/);
    expect(a.text).not.toMatch(/Suggested/);
    expect((await read()).history.find((v) => v.version === 'v1.5')).toMatchObject({ status: 'Live', learned: true });

    await undoProposal(db, 'sarah', fix.id);
    a = await ask('sarah', 2, halden, 'What changed in the skill?');
    expect(a.text).toMatch(/^Match and explain cash breaks is on \*\*v1\.3\*\*/);
    expect(a.text).toMatch(/Undone: v1\.5 \(changed settlement instructions/);
  });
});
