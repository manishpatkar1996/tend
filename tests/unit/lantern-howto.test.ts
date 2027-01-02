// Lantern's how-to answers name the chat's own workflow and skill (run 48): on Wednesday's corporate action chat they
// pointed at Match and explain cash breaks, the skill that was wrong for corporate actions, and offered the 07:30
// statement rule to workflows that have no late statement.
import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import * as schema from '@/db/schema';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { freshDb } from './fresh-db';

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});
const lantern = async (id: string) => (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id))).filter((m) => m.kind === 'lantern').pop()!.payload as { topic: string; happened: string; why: string; todo: { label: string; href?: string; action?: string }[]; learn: string; learnLabel: string };
const hrefs = (p: { todo: { href?: string; action?: string }[] }) => p.todo.map((x) => x.href ?? x.action);

describe('Lantern how-to answers follow the chat', () => {
  it('a Daily cash breaks chat names its skill and offers its owner the 07:30 rule', async () => {
    const id = await chat.startChat(db, 'sarah', 0, { documentId: 'larkspur' });
    const { wf, ctx } = await chat.howToContext(db, id);
    expect(wf).toBe('nda');
    expect(ctx).toMatchObject({ wfName: 'Daily cash breaks', skill: { id: 'nda', name: 'Match and explain cash breaks' }, lateInput: true, waitRule: null });
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'How do I fix a wrong result?' });
    const improve = await lantern(id);
    expect(improve.topic).toBe('improve');
    expect(improve.todo[0]).toEqual({ label: 'See what Match and explain cash breaks has learned', href: '/skills/match-and-explain-cash-breaks' });
    await chat.sendInChat(db, 'sarah', 0, id, { text: 'How do I add a rule?' });
    expect(hrefs(await lantern(id))).toEqual(['/workflows/daily-cash-breaks?tab=settings', 'rule']);
  });

  it('a Position breaks chat names Position breaks and its skill, and has no 07:30 rule to offer', async () => {
    const id = await chat.startChat(db, 'mike', 0, { workflowId: 'stmt' });
    expect((await chat.howToContext(db, id)).ctx).toMatchObject({ wfName: 'Position breaks', skill: { id: 'markup', name: 'Match position breaks' }, lateInput: false });
    await chat.sendInChat(db, 'mike', 0, id, { text: 'How do I add a rule?' });
    const rules = await lantern(id);
    expect(rules.todo).toEqual([{ label: 'Open Position breaks settings', href: '/workflows/position-breaks?tab=settings' }]);
    await chat.sendInChat(db, 'mike', 0, id, { text: 'How do I correct a mistake?' });
    const improve = await lantern(id);
    expect(hrefs(improve)).toEqual(['/skills/match-position-breaks', '/workflows/position-breaks?tab=improve']);
    expect(improve.learnLabel).toBe('What Match position breaks is good at, and not for');
    // How Tend decides names this chat's skill, and the cash statement's records only in a cash chat.
    await chat.sendInChat(db, 'mike', 0, id, { text: 'How does it decide a position is a break?' });
    const checks = await lantern(id);
    expect(checks.topic).toBe('checks');
    expect(checks.happened).toBe('You asked how Tend decides. Match position breaks checks each line against the fund ledger and the records Tend can read. Each line it calls matched, explained or open quotes the line it\u2019s based on, and Tend checks every quote against the document before you see it.');
    expect(checks.todo).toEqual([{ label: 'See what Match position breaks is good at', href: '/skills/match-position-breaks' }]);
  });

  it('the corporate action chat, once matched, points at Match corporate action breaks, not the cash skill', async () => {
    const id = await chat.startChat(db, 'sarah', 2, { documentId: 'license' });
    await chat.ensureCreditNoteSkill(db, 'sarah', 2);
    await chat.checkCreditNote(db, 'sarah', 2, id);
    const { wf, ctx } = await chat.howToContext(db, id);
    expect(wf).toBe('lic');
    expect(ctx).toMatchObject({ wfName: 'Corporate action breaks', skill: { id: 'license', name: 'Match corporate action breaks' }, lateInput: false });
    await chat.sendInChat(db, 'sarah', 2, id, { text: 'How do I fix a wrong result?' });
    const improve = await lantern(id);
    expect(hrefs(improve)).toEqual(['/skills/match-corporate-action-breaks', '/workflows/corporate-action-breaks?tab=improve']);
    expect(JSON.stringify(improve)).not.toMatch(/cash breaks/i);
    await chat.sendInChat(db, 'sarah', 2, id, { text: 'How do I share this skill?' });
    expect((await lantern(id)).todo).toEqual([{ label: 'Open Match corporate action breaks', href: '/skills/match-corporate-action-breaks' }]);
    await chat.sendInChat(db, 'sarah', 2, id, { text: 'How do I make it run on its own?' });
    expect((await lantern(id)).learnLabel).toBe('Corporate action breaks: autonomy path');
    await chat.sendInChat(db, 'sarah', 2, id, { text: 'How do I add a rule?' });
    expect(hrefs(await lantern(id))).toEqual(['/workflows/corporate-action-breaks?tab=settings']);
  });

  it('the autonomy answer says where On its own stands for Daily cash breaks, and links to its Settings', async () => {
    const ask = async (who: string, id: string) => { await chat.sendInChat(db, who, 0, id, { text: 'How do I make it run on its own?' }); return lantern(id); };
    const id = await chat.startChat(db, 'sarah', 0, { workflowId: 'nda' });
    const notYet = await ask('sarah', id);
    expect(notYet.topic).toBe('autonomy');
    expect(notYet.happened).toBe('You asked how Daily cash breaks runs on its own. Not yet: every run waits for your review. Tend offers this once 95% of its last 20 runs are accepted as they were, with no break missed in 14 days.');
    expect(notYet.todo).toEqual([{ label: 'Open Daily cash breaks settings', href: '/workflows/daily-cash-breaks?tab=settings' }]);
    await db.update(schema.demoState).set({ day: 2 }).where(eq(schema.demoState.id, 1));
    const earned = await ask('sarah', id);
    expect(earned.happened).toMatch(/It has earned it: 19 of its last 20 runs were accepted as they were, and no break was missed in 14 days\. Turn On its own on in its settings\.$/);
    expect(hrefs(earned)).toEqual(['/workflows/daily-cash-breaks?tab=settings']);
    await db.update(schema.demoState).set({ autoRun: true }).where(eq(schema.demoState.id, 1));
    const on = await ask('sarah', id);
    expect(on.happened).toMatch(/It already does: new statements are matched as they arrive/);
    expect(on.why).toMatch(/^Turn On its own off in its settings/);
    // Mike runs Sarah's workflow: he's told it's hers and isn't sent to a switch he can't use.
    const mike = await chat.startChat(db, 'mike', 2, { workflowId: 'nda' });
    const theirs = await ask('mike', mike);
    expect(theirs.happened).toBe('You asked how Daily cash breaks runs on its own. It\u2019s Sarah\u2019s workflow, so Sarah decides. On its own is on: statements are matched as they arrive.');
    expect(hrefs(theirs)).toEqual(['/workflows/daily-cash-breaks']);
    await db.update(schema.demoState).set({ day: 0, autoRun: false }).where(eq(schema.demoState.id, 1));
    // Other workflows have no switch: the answer points at the autonomy path and names no stop the product doesn't have.
    const pos = await chat.startChat(db, 'sarah', 0, { workflowId: 'stmt' });
    const path = await ask('sarah', pos);
    expect(hrefs(path)).toEqual(['/workflows/position-breaks']);
    expect(JSON.stringify(path)).not.toMatch(/8 of 10|exceptions only/);
  });

  it('with nothing known about the workflow, says "the workflow" and links only to what exists', () => {
    expect(chat.howTo('How do I add a rule?', 'mine')?.todo).toEqual([{ label: 'Open the workflow\u2019s settings', href: '/workflows/mine?tab=settings' }]);
    expect(hrefs(chat.howTo('How do I teach it?', 'mine')!)).toEqual(['/workflows/mine?tab=improve']);
    expect(chat.howTo('How do I share it with the team?', 'mine')?.todo).toEqual([{ label: 'See your workflows and skills', href: '/workflows' }]);
    expect(chat.howTo('How does it run by itself?', 'mine')?.learnLabel).toBe('This workflow: autonomy path');
    expect(chat.howTo('How can I trust the match?', 'mine')?.todo).toEqual([{ label: 'See your workflows and skills', href: '/workflows' }]);
    expect(chat.howTo('How can I trust the match?', 'nda')?.happened).toMatch(/^You asked how Tend decides\. Match and explain cash breaks checks each line against the fund ledger, the expected receipts and the settlement instructions on file\./);
  });
});
