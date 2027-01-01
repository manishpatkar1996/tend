import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { nextLesson, doneLessons, levelFor, lessonButton, type LessonSignals } from '@/lib/lessons';
import { draftFromSopRules, SAMPLE_SOP } from '@/lib/skills/sop';
import { progress, acceptedFixes } from '@/lib/stats';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const base: LessonSignals = { day: 0, reviewed: false, asked: false, usedAt: false, lastChat: null, corrected: false, improvementOpen: false, improvementAccepted: false, forked: false, prepareAhead: false, autoRun: false };

describe('adoption engine', () => {
  it('starts with opening a line\u2019s sources, then asking in chat', () => {
    expect(nextLesson(base)).toMatchObject({ n: 3, done: 0, action: { taskId: 'in-lark' } });
    // A statement started but not reviewed (stopped on its questions) leaves the sources lesson in place.
    expect(nextLesson({ ...base, lastChat: 'c1' })).toMatchObject({ n: 3, done: 0 });
    expect(nextLesson({ ...base, reviewed: true, lastChat: 'c1' })).toMatchObject({ n: 1, done: 1, action: { href: '/chat/c1' } });
  });
  it('offers the improvement as soon as one is open, then spotted work, then letting go', () => {
    expect(nextLesson({ ...base, day: 2, improvementOpen: true }).n).toBe(5);
    expect(nextLesson({ ...base, day: 2, improvementAccepted: true }).n).toBe(6);
    expect(nextLesson({ ...base, day: 2, improvementAccepted: true, forked: true }).n).toBe(7);
    expect(nextLesson({ ...base, day: 3, improvementAccepted: true, forked: true, prepareAhead: true }).n).toBe(8);
  });
  it('before the overnight fix exists, says what happens next instead of offering a button', () => {
    const waiting = nextLesson({ ...base, day: 1, reviewed: true, corrected: true });
    expect(waiting).toMatchObject({ n: 5, action: null });
    expect(waiting.why).toMatch(/overnight/);
    expect(nextLesson({ ...base, day: 2, corrected: true, improvementOpen: true })).toMatchObject({ n: 5, action: { label: 'See the fix' } });
  });
  it('keeps a button when the task it points at is no longer on Home', () => {
    const none = () => null;
    const onHome = (id: string) => id === 'in-lic';
    // Wednesday, the Larch task still on Home: the task button.
    const wed = nextLesson({ ...base, day: 2, improvementAccepted: true });
    expect(lessonButton(wed.action, onHome, none)).toEqual({ label: 'Match the Larch Mining split', taskId: 'in-lic' });
    // Opened but not forked: back to its chat, where the fork is offered.
    expect(lessonButton(wed.action, () => false, (d) => (d === 'license' ? 'c9' : null))).toEqual({ label: 'Open the Larch Mining chat', href: '/chat/c9' });
    // Thursday, never opened: the Larch task was Wednesday's, so fork the skill directly.
    const thu = nextLesson({ ...base, day: 3, improvementAccepted: true });
    expect(thu.n).toBe(6);
    expect(lessonButton(thu.action, () => false, none)).toEqual({ label: 'Fork a skill', href: '/skills/new?fork=nda' });
    // Monday, Northbridge opened but the run not finished: back to that chat.
    expect(lessonButton(nextLesson(base).action, () => false, (d) => (d === 'larkspur' ? 'c1' : null))).toEqual({ label: 'Open the Northbridge chat', href: '/chat/c1' });
    // Wednesday with no correction yet: the Halden chat from Tuesday.
    expect(lessonButton(nextLesson({ ...base, day: 2 }).action, () => false, (d) => (d === 'corvane' ? 'c2' : null))).toEqual({ label: 'Open the Halden chat', href: '/chat/c2' });
    expect(lessonButton(null, onHome, none)).toBeNull();
  });
  it('"Correct a result" keeps a button all week, even if she never opened Halden', () => {
    const none = () => null;
    const later = (day: number) => nextLesson({ ...base, day });
    // Thursday with Tend matching on its own: the Halden match waiting for review.
    const thu = later(3);
    expect(thu.n).toBe(4);
    expect(lessonButton(thu.action, (id) => id === 'rd-sab' || id === 'rd-kes-thu', none)).toEqual({ label: 'Review the Halden match', taskId: 'rd-sab' });
    // Thursday by hand (On its own off): that day's Northbridge statement, which has a break to look at.
    expect(lessonButton(thu.action, (id) => id === 'in-sab' || id === 'in-kes-thu', none)).toEqual({ label: 'Open the Northbridge statement', taskId: 'in-kes-thu' });
    // Wednesday by hand: the Northbridge statement on Home, before Tuesday's Halden chat (its review may be accepted).
    expect(lessonButton(later(2).action, (id) => id === 'in-kes', (d) => (d === 'corvane' ? 'c2' : null))).toEqual({ label: 'Open the Northbridge statement', taskId: 'in-kes' });
    // Thursday with nothing to review and no Halden chat: a new chat to run a statement in.
    expect(lessonButton(thu.action, () => false, none)).toEqual({ label: 'Try it on a statement', href: '/chat' });
  });
  it('counts lessons from the data and names a level', () => {
    const all = { ...base, day: 3, asked: true, usedAt: true, reviewed: true, corrected: true, improvementAccepted: true, forked: true, prepareAhead: true, autoRun: true };
    expect(doneLessons(all).size).toBe(8);
    expect(levelFor(8)).toBe('Letting go');
    expect(levelFor(0)).toBe('Getting started');
    expect(nextLesson(all).action).toBeNull();
  });
});

describe('progress', () => {
  it('shows a percentile only in the top half', () => {
    const wfs = [{ id: 'nda', perWeek: 10, coverage: null, firstSkill: 'nda' }];
    expect(progress({ persona: 'sarah', day: 0, week: { statementRuns: 0, skillRuns: {} }, workflows: wfs, fixes: 0 }).percentile).toBeNull();
    expect(progress({ persona: 'sarah', day: 2, week: { statementRuns: 3, skillRuns: {} }, workflows: wfs, fixes: 1 })).toMatchObject({ minutes: 40, percentile: 10, fixes: 1 });
  });
});

describe('fixes taught', () => {
  it('still counts an applied fix after the night archives it, but not a rejected or undone one', () => {
    expect(acceptedFixes([
      { kind: 'skill_change', status: 'accepted', result: 'Applied as v1.5.' },
      { kind: 'skill_change', status: 'archived', result: 'Applied as v1.5. The Halden statement was re-run.' },
      { kind: 'skill_change', status: 'archived', result: 'Not applied.' },
      { kind: 'skill_change', status: 'archived', result: 'Undone. Match and explain cash breaks is back to v1.4.' },
      { kind: 'preference', status: 'accepted', result: 'Added.' },
    ])).toBe(2);
  });
});

describe('creating a workflow from a procedure', () => {
  it('drafts ordered steps, puts people at the end, and asks about vague words', () => {
    const d = draftFromSopRules(SAMPLE_SOP);
    expect(d.name).toBe('Settlement instruction changes');
    expect(d.steps[0].name).toBe('Gather the inputs');
    const firstYou = d.steps.findIndex((x) => x.kind === 'you');
    expect(d.steps.slice(firstYou).every((x) => x.kind === 'you')).toBe(true);
    expect(d.steps[firstYou].name).toBe('You review everything');
    expect(d.questions[0]).toMatch(/\u201clarge\u201d.*Above what amount\?/);
    expect(d.inputs).toContain('Settlement instruction list');
  });
});

describe('feedback and Lantern', () => {
  it('a run with a missing EUR statement opens Lantern; its actions add a rule (Sarah owns the workflow) and draft a query', async () => {
    const id = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    const lan = await last(id, 'lantern');
    expect(lan.payload).toMatchObject({ trigger: 'missing_input' });
    await chat.lanternAct(db, 'sarah', id, lan.id, 'rule');
    const [w] = await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'nda'));
    expect(w.inputRules.some((r) => /07:30/.test(r.text))).toBe(true);
    await chat.lanternAct(db, 'sarah', id, lan.id, 'query');
    expect((await last(id, 'canned')).payload).toMatchObject({ key: 'lanternQuery' });
    await chat.lanternAct(db, 'sarah', id, lan.id, 'ask');
    expect(String((await last(id, 'assistant')).payload.text)).toMatch(/^The run checked \d+ things: \d+ matched/); // from the run, not a script
    await chat.lanternAct(db, 'sarah', id, lan.id, 'helpful');
    await chat.lanternAct(db, 'sarah', id, lan.id, 'not_helpful'); // only the first answer counts
    const fb = (await db.select().from(schema.events).where(eq(schema.events.type, 'lantern_feedback'))).filter((e) => e.data.chatId === id);
    expect(fb).toEqual([expect.objectContaining({ data: expect.objectContaining({ helpful: true, trigger: 'missing_input' }) })]);
    await chat.lanternAct(db, 'sarah', id, lan.id, 'close');
    expect((await last(id, 'lantern')).payload).toMatchObject({ dismissed: true });
    await chat.acceptReview(db, 'sarah', id, (await last(id, 'review')).id);
    const res = (await db.select().from(schema.events).where(eq(schema.events.type, 'lantern_resolved'))).filter((e) => e.data.chatId === id);
    expect(res).toHaveLength(1);
    // The next Halden run is held by the rule: Lantern says so, doesn't offer the same rule again, and links to where it can be turned off.
    const id2 = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'sarah', id2, (await last(id2, 'form')).id);
    const held = (await last(id2, 'lantern')).payload as { trigger: string; happened: string; why: string; todo: { label: string; action?: string; href?: string }[] };
    expect(held.trigger).toBe('stopped_input');
    expect(held.happened).toMatch(/^Tend is waiting, as your input rule asks: \u201cWait until 07:30/);
    expect(held.todo.map((x) => x.action ?? x.href)).toEqual(['query', '/workflows/daily-cash-breaks?tab=settings', 'ask']);
    expect(held.why).not.toMatch(/would have caught/);
    await chat.lanternAct(db, 'sarah', id2, (await last(id2, 'lantern')).id, 'ask');
    expect(String((await last(id2, 'assistant')).payload.text)).toMatch(/Your input rule \u201cWait until 07:30.*\u201d is holding it\./);
    // Put the workflow back for the other tests.
    await db.update(schema.workflows).set({ inputRules: w.inputRules.filter((r) => !/07:30/.test(r.text)) }).where(eq(schema.workflows.id, 'nda'));
  });
  it('how-to questions about Tend get Lantern and no model reply; other questions go to the model', async () => {
    expect(chat.howTo('How do I undo a fix?')?.topic).toBe('undo');
    expect(chat.howTo('Where can I see what Tend remembers?')?.topic).toBe('memory');
    expect(chat.howTo('How do I connect the ledger?')?.topic).toBe('access');
    expect(chat.howTo('How do I calculate FX timing differences?')).toBeNull();
    expect(chat.howTo('Where can I see the fixes?')?.topic).toBe('undo');
    expect(chat.howTo('Where is the Halden statement?')).toBeNull(); // a question about the work: the model answers
    expect(chat.howTo('Where can I see what is waiting for me?')).toBeNull();
    // Asking to stop waiting gets the settings, not an offer to add the rule.
    const stop = chat.howTo('How do I stop it waiting for the EUR statement?');
    expect(stop?.topic).toBe('rules');
    expect(stop?.todo.some((x) => x.action === 'rule')).toBe(false);
    expect(chat.howTo('How can I make it wait until 07:30?')?.todo.some((x) => x.action === 'rule')).toBe(true);
    const id = await chat.startChat(db, 'mike', 0, { text: 'How do I undo a fix?' });
    expect((await last(id, 'lantern')).payload).toMatchObject({ topic: 'undo', trigger: 'how_to' });
    expect((await last(id, 'user')).payload).not.toHaveProperty('awaitingReply');
    const id2 = await chat.startChat(db, 'mike', 0, { text: 'How do I calculate FX timing differences?' });
    expect((await msgs(id2)).some((m) => m.kind === 'lantern')).toBe(false);
    expect((await last(id2, 'user')).payload).toMatchObject({ awaitingReply: true });
  });
  it('Lantern opened by hand says where the run really is, and a how-to doesn\u2019t offer a rule that\u2019s already on', async () => {
    expect(chat.runStateLine('waiting', { waitingFor: { position: 2, kind: 'review', step: 'Match' } })).toBe('Tend has matched it. It\u2019s waiting for your review.');
    expect(chat.runStateLine('waiting', { waitingFor: { position: 3, kind: 'ok', step: 'Draft custodian queries' } })).toBe('You reviewed it. Next step: draft custodian queries. Nothing goes out without your OK.');
    expect(chat.runStateLine('needs_input', { needs: { kind: 'inputs', missing: ['Cash ledger'] } })).toBe('This run is waiting for the cash ledger before it can match.');
    expect(chat.runStateLine('needs_input', { needs: { kind: 'inputs', missing: ['EUR statement'], rule: 'Wait until 07:30' } })).toMatch(/^Tend is waiting, as your input rule asks: \u201cWait until 07:30\u201d/);
    expect(chat.runStateLine('failed', {})).toMatch(/stopped before it finished/);
    expect(chat.runStateLine('done', {})).toBe('This run finished. Nothing is stuck.');
    // Accepted, waiting at the draft step: not "waiting for your review".
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    await chat.askLantern(db, 'mike', id, null);
    expect(String((await last(id, 'lantern')).payload.happened)).toBe('Tend has matched it. It\u2019s waiting for your review.');
    // Its first button is the next step: the review she hasn't done.
    expect(((await last(id, 'lantern')).payload.todo as { label: string }[]).map((x) => x.label)).toEqual(['Go to the review', 'Ask Tend about this run', 'See the workflow']);
    await chat.lanternAct(db, 'mike', id, (await last(id, 'lantern')).id, 'close');
    await chat.acceptReview(db, 'mike', id, (await last(id, 'review')).id);
    // Reopening the same Lantern reads the run again: she has reviewed it since.
    await chat.askLantern(db, 'mike', id, null);
    expect((await last(id, 'lantern')).payload).toMatchObject({ dismissed: false });
    expect(String((await last(id, 'lantern')).payload.happened)).toMatch(/^You reviewed it\. Next step: draft custodian queries\./);
    expect(((await last(id, 'lantern')).payload.todo as { label: string }[])[0]).toEqual({ label: 'Draft a custodian query', action: 'draft' });
    // With the 07:30 rule on, "how do I add a rule" says it's on and doesn't offer it.
    const on = chat.howTo('How do I add a rule?', 'nda', { waitRule: 'Wait until 07:30 for every account\u2019s statement' });
    expect(on?.happened).toMatch(/Your rule \u201cWait until 07:30 for every account\u2019s statement\u201d is on\./);
    expect(on?.todo.some((x) => x.action === 'rule')).toBe(false);
    // A how-to answer closes when the next question goes to the model; it doesn't sit beside the new reply.
    await chat.sendInChat(db, 'mike', 0, id, { text: 'How do I add a rule?' });
    expect((await last(id, 'lantern')).payload).toMatchObject({ trigger: 'how_to', dismissed: false });
    await chat.sendInChat(db, 'mike', 0, id, { text: 'Why is the wire open?' });
    expect((await last(id, 'lantern')).payload).toMatchObject({ trigger: 'how_to', dismissed: true });
    // The Lantern button then reopens the one about the run, not the old how-to answer.
    await chat.askLantern(db, 'mike', id, null);
    const open = (await msgs(id)).filter((m) => m.kind === 'lantern' && !m.payload.dismissed);
    expect(open.map((m) => m.payload.topic)).toEqual(['run_state']);
    // Same after a stuck run: the stuck Lantern comes back, with what's missing.
    const h = await chat.startChat(db, 'mike', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'mike', h, (await last(h, 'form')).id);
    await chat.sendInChat(db, 'mike', 1, h, { text: 'How do I undo a fix?' });
    await chat.askLantern(db, 'mike', h, null);
    const back = (await msgs(h)).filter((m) => m.kind === 'lantern' && !m.payload.dismissed);
    expect(back.map((m) => m.payload.trigger)).toEqual(['missing_input']);
  });
  it('Lantern\u2019s "Draft a custodian query" writes the draft, and an open Lantern follows the run', async () => {
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    // Opened before Accept and left open, it says what's true after Accept without reopening.
    await chat.askLantern(db, 'mike', id, null);
    await chat.acceptReview(db, 'mike', id, (await last(id, 'review')).id);
    expect(String((await last(id, 'lantern')).payload.happened)).toMatch(/^You reviewed it\. Next step: draft custodian queries\./);
    const lan = await last(id, 'lantern');
    await chat.lanternAct(db, 'mike', id, lan.id, 'draft');
    expect((await msgs(id)).filter((m) => m.kind === 'draft')).toHaveLength(1);
    const after = (await last(id, 'lantern')).payload;
    expect(after).toMatchObject({ happened: 'This run finished. Nothing is stuck.', done: ['draft'] });
    expect((after.todo as { label: string }[]).map((x) => x.label)).toEqual(['Ask Tend about this run', 'See the workflow']);
    // Pressed again (a double click), it doesn't write a second draft.
    await chat.lanternAct(db, 'mike', id, lan.id, 'draft');
    expect((await msgs(id)).filter((m) => m.kind === 'draft')).toHaveLength(1);
  });
  it('accepting a review asks for feedback; Partly with a reason is stored with its cause', async () => {
    const id = await chat.startChat(db, 'mike', 0, { documentId: 'larkspur' });
    await chat.submitForm(db, 'mike', id, (await last(id, 'form')).id);
    await chat.acceptReview(db, 'mike', id, (await last(id, 'review')).id);
    const fb = await last(id, 'feedback');
    await chat.submitFeedback(db, 'mike', id, fb.id, 'partly', ['Wrong answer', 'Not a reason']);
    const rows = await db.select().from(schema.runFeedback).where(eq(schema.runFeedback.chatId, id));
    expect(rows).toEqual([expect.objectContaining({ answer: 'partly', reasons: ['Wrong answer'], cause: 'wrong_answer' })]);
    await chat.submitFeedback(db, 'mike', id, fb.id, 'yes', []);
    expect(await db.select().from(schema.runFeedback).where(eq(schema.runFeedback.chatId, id))).toHaveLength(1);
  });
});
