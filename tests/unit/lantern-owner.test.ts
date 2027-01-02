import { describe, it, expect, beforeEach } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import * as schema from '@/db/schema';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { freshDb } from './fresh-db';

// Daily cash breaks is Sarah's; Mike runs it for Fund C. Only Sarah changes its input rules (`ownWorkflow` in actions.ts),
// so Lantern mustn't offer Mike the 07:30 rule, and a press from him must not change Sarah's workflow.
let db: Db;
beforeEach(async () => {
  db = await freshDb();
});
type Lan = { trigger?: string; happened: string; why: string; todo: { label: string; action?: string }[]; done?: string[] };
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const stuckLantern = async (id: string) => (await msgs(id)).find((m) => m.kind === 'lantern' && ['missing_input', 'stopped_input'].includes((m.payload as Lan).trigger ?? ''))!;
const waitRules = async () => (await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'nda')))[0].inputRules.filter((r) => /07:30/.test(r.text));
/** The Halden statement matched in a new chat: the EUR statement is missing, so Lantern opens as stuck. */
async function halden(who: string) {
  const c = await chat.startChat(db, who, 0, { documentId: 'corvane', text: 'Check this' });
  await chat.submitForm(db, who, c, (await msgs(c)).find((m) => m.kind === 'form')!.id);
  return c;
}

describe('Lantern and input rules on a colleague\u2019s workflow', () => {
  it('Sarah, who owns Daily cash breaks, is offered the 07:30 rule and adding it works', async () => {
    const c = await halden('sarah');
    const l = await stuckLantern(c);
    expect((l.payload as Lan).todo.map((x) => x.label)).toContain('Add a rule: wait until 07:30 for every account');
    expect((l.payload as Lan).why).not.toMatch(/to change/);
    await chat.lanternAct(db, 'sarah', c, l.id, 'rule');
    expect(await waitRules()).toHaveLength(1);
  });

  it('Mike\u2019s stuck Lantern offers no rule and says whose workflow it is; a press from him changes nothing', async () => {
    const c = await halden('mike');
    const l = await stuckLantern(c);
    const p = l.payload as Lan;
    expect(p.todo.map((x) => x.label)).toEqual(['Draft a query asking for the EUR statement', 'Ask Tend about this run']);
    expect(p.why).toBe('Tend doesn\u2019t match on partial inputs. Once the EUR statement is there, run the workflow again. Daily cash breaks is Sarah\u2019s workflow, so its input rules are Sarah\u2019s to change.');
    // A stale or forged press: nothing added, nothing counted as a Lantern action.
    await chat.lanternAct(db, 'mike', c, l.id, 'rule');
    expect(await waitRules()).toHaveLength(0);
    expect(((await msgs(c)).find((m) => m.id === l.id)!.payload as Lan).done ?? []).not.toContain('rule');
    expect((await db.select().from(schema.events).where(eq(schema.events.type, 'lantern_action'))).filter((e) => (e.data as { chatId?: string }).chatId === c)).toHaveLength(0);
    // Ask doesn't tell him to add the rule either.
    await chat.lanternAct(db, 'mike', c, l.id, 'ask');
    const ask = ((await msgs(c)).pop()!.payload as { text: string }).text;
    expect(ask).toMatch(/^The run checked 12 things/);
    expect(ask).not.toMatch(/07:30 rule/);
  });

  it('a run held by Sarah\u2019s rule tells Mike it\u2019s her rule, not his, and links to read it', async () => {
    const s = await halden('sarah');
    await chat.lanternAct(db, 'sarah', s, (await stuckLantern(s)).id, 'rule');
    const c = await halden('mike');
    const p = (await stuckLantern(c)).payload as Lan;
    expect(p.trigger).toBe('stopped_input');
    expect(p.happened).toMatch(/^Tend is waiting, as Sarah\u2019s input rule asks: \u201cWait until 07:30/);
    expect(p.todo.map((x) => x.label)).toEqual(['Draft a query asking for the EUR statement', 'See the workflow\u2019s rules', 'Ask Tend about this run']);
    expect(p.why).toMatch(/Daily cash breaks is Sarah\u2019s workflow, so its input rules are Sarah\u2019s to change\.$/);
    const note = (await msgs(c)).filter((m) => m.kind === 'assistant').pop()!.payload as { text: string };
    expect(note.text).toMatch(/^Waiting, as Sarah\u2019s input rule on Daily cash breaks asks\./);
    expect(note.text).not.toMatch(/turn the rule off/);
    await chat.lanternAct(db, 'mike', c, (await stuckLantern(c)).id, 'ask');
    expect(((await msgs(c)).pop()!.payload as { text: string }).text).toMatch(/Sarah\u2019s input rule \u201cWait until 07:30.*\u201d is holding it\./);
  });

  it('"How do I run this?" on a held run answers from its stuck panel: whose rule, the query, and run it again once it\u2019s in', async () => {
    const s = await halden('sarah');
    await chat.lanternAct(db, 'sarah', s, (await stuckLantern(s)).id, 'rule');
    const open = async (c: string) => (await msgs(c)).filter((m) => m.kind === 'lantern' && !(m.payload as { dismissed?: boolean }).dismissed).pop()!.payload as Lan & { topic: string; about?: string };
    const m = await halden('mike');
    await chat.sendInChat(db, 'mike', 0, m, { text: 'How do I run this?' });
    const p = await open(m);
    expect(p.topic).toBe('run');
    expect(p.about).toBe('stuck');
    expect(p.happened).toMatch(/^You asked how to run this\. Tend is waiting, as Sarah\u2019s input rule asks: \u201cWait until 07:30/);
    expect(p.todo.map((x) => x.label)).toEqual(['Draft a query asking for the EUR statement', 'See the workflow\u2019s rules', 'Ask Tend about this run']);
    expect(p.why).toMatch(/Once it\u2019s in, run the workflow again\..*Sarah\u2019s to change\.$/);
    // Her own held chat: her rule, with its switch; a query already drafted from the stuck panel stays done.
    const c = await chat.startChat(db, 'sarah', 0, { documentId: 'corvane', text: 'Again' });
    const form = (await msgs(c)).find((x) => x.kind === 'form');
    if (form) await chat.submitForm(db, 'sarah', c, form.id);
    await chat.lanternAct(db, 'sarah', c, (await stuckLantern(c)).id, 'query');
    await chat.sendInChat(db, 'sarah', 0, c, { text: 'How do I start?' });
    const q = await open(c);
    expect(q.happened).toMatch(/^You asked how to run this\. Tend is waiting, as your input rule asks/);
    expect(q.todo.map((x) => x.label)).toContain('Change or turn off the rule');
    expect(q.done).toEqual(['query']);
    // The bare run line names the owner's rule too.
    expect(chat.runStateLine('needs_input', { needs: { kind: 'inputs', missing: ['EUR statement'], rule: 'Wait until 07:30' } }, 'Sarah')).toMatch(/^Tend is waiting, as Sarah\u2019s input rule asks/);
  });

  it('Sarah\u2019s own held run still says "your input rule" with Change or turn off the rule', async () => {
    const s = await halden('sarah');
    await chat.lanternAct(db, 'sarah', s, (await stuckLantern(s)).id, 'rule');
    const c = await chat.startChat(db, 'sarah', 0, { documentId: 'corvane', text: 'Again' });
    const form = (await msgs(c)).find((m) => m.kind === 'form');
    if (form) await chat.submitForm(db, 'sarah', c, form.id);
    const p = (await stuckLantern(c)).payload as Lan;
    expect(p.happened).toMatch(/^Tend is waiting, as your input rule asks/);
    expect(p.todo.map((x) => x.label)).toContain('Change or turn off the rule');
  });

  it('"How do I add a rule?" offers the rule to Sarah only, and tells Mike whose rules they are', () => {
    const q = 'How do I add a rule?';
    expect(chat.howTo(q, 'nda')!.todo.map((x) => x.label)).toEqual(['Open Daily cash breaks settings', 'Add a rule: wait until 07:30 for every account']);
    const m = chat.howTo(q, 'nda', { owner: 'Sarah' })!;
    expect(m.todo.map((x) => x.label)).toEqual(['Open Daily cash breaks settings']);
    expect(m.happened).toMatch(/Daily cash breaks is Sarah\u2019s: you can read its rules, and Sarah changes them\.$/);
    // "Stop waiting" doesn't tell him he can turn rules off, and a rule that's on is named as hers.
    const off = chat.howTo('How do I stop it waiting for the EUR statement?', 'nda', { owner: 'Sarah', waitRule: 'Wait until 07:30' })!;
    expect(off.happened).not.toMatch(/where you can turn any rule off/);
    expect(off.happened).toMatch(/Sarah\u2019s rule \u201cWait until 07:30\u201d is on\./);
  });

  it('howToContext names the owner for Mike\u2019s chat and nobody for Sarah\u2019s', async () => {
    const m = await halden('mike');
    const s = await halden('sarah');
    expect((await chat.howToContext(db, m)).ctx.owner).toBe('Sarah');
    expect((await chat.howToContext(db, s)).ctx.owner).toBeNull();
  });

  it('the wrap-up offers "Make it required in Daily cash breaks" to Sarah only; Mike’s choice changes nothing', async () => {
    const wrapOf = async (who: string) => {
      const c = await halden(who);
      await chat.acceptReview(db, who, c, (await msgs(c)).find((m) => m.kind === 'review')!.id);
      const w = (await msgs(c)).filter((m) => m.kind === 'wrap').pop()!;
      const items = (w.payload as { items: { k: string; notOwner?: boolean }[] }).items;
      return { c, w, idx: items.findIndex((i) => i.k === 'context'), items };
    };
    const eurRequired = async () => (await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'nda')))[0].inputs.find((i) => /EUR statement/.test(i.name))?.required;
    const before = await eurRequired();
    const m = await wrapOf('mike');
    expect(m.items[m.idx].notOwner).toBe(true);
    await chat.wrapChoice(db, 'mike', m.c, m.w.id, m.idx, 'required');
    expect(await eurRequired()).toBe(before);
    const s = await wrapOf('sarah');
    expect(s.items[s.idx].notOwner).toBeUndefined();
    await chat.wrapChoice(db, 'sarah', s.c, s.w.id, s.idx, 'required');
    expect(await eurRequired()).toBe('Required');
  });
});
