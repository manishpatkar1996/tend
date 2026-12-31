import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
type Lan = { topic: string; happened: string; todo: { label: string; action?: string; href?: string }[]; why: string; dismissed?: boolean };
const lantern = async (id: string) => (await msgs(id)).filter((m) => m.kind === 'lantern').pop()!.payload as Lan;
const answers = async (id: string) => (await msgs(id)).filter((m) => m.kind === 'canned');

describe('Lantern beside a single skill\u2019s answer (most of Today: no run)', () => {
  it('a position file: waiting for her, then accepted, the next step\u2019s draft, and that draft marked not right', async () => {
    const c = (await chat.openTask(db, 'sarah', 0, 'in-bw'))!;
    await chat.askLantern(db, 'sarah', c, null);
    let l = await lantern(c);
    expect(l.topic).toBe('answer'); // not the general "Lantern explains what Tend is doing" panel
    expect(l.happened).toBe('\u201cNorthbridge positions, Fund A\u201d is an answer from Match position breaks, a single skill, not a workflow run. It\u2019s waiting for your review: Accept it if it\u2019s right, or Not right if it isn\u2019t.');
    expect(l.todo.map((x) => x.label)).toEqual(['Go to the answer', 'Ask Tend about this answer', 'See what Match position breaks is good at']);
    expect(l.todo[0].action).toBe('answer');

    // Left open, it follows the card.
    await chat.acceptCanned(db, 'sarah', c, (await answers(c))[0].id);
    l = await lantern(c);
    expect(l.happened).toBe('You accepted \u201cNorthbridge positions, Fund A\u201d. Nothing here is waiting for you. Next, Tend can draft a custodian query from it.');
    expect(l.todo.map((x) => x.label)).not.toContain('Go to the answer');

    await chat.cannedNext(db, 'sarah', c, 'reply');
    l = await lantern(c);
    expect(l.happened).toMatch(/^\u201cDraft query to Northbridge\u201d is a draft from Draft a custodian query\. Nothing has been sent\./);
    expect(l.todo[0].label).toBe('Go to the draft');

    await chat.rejectCanned(db, 'sarah', c, (await answers(c))[1].id);
    l = await lantern(c);
    expect(l.happened).toBe('You marked \u201cDraft query to Northbridge\u201d not right, so don\u2019t send it as it is. Tonight\u2019s run reads it with the day\u2019s other corrections.');
    expect(l.todo.map((x) => x.label)).toEqual(['Ask Tend about this answer', 'See what Draft a custodian query has learned']);

    // Ask answers about the answer, not "this run".
    await chat.lanternAct(db, 'sarah', c, (await msgs(c)).filter((m) => m.kind === 'lantern').pop()!.id, 'ask');
    expect(((await msgs(c)).pop()!.payload as { text: string }).text).toMatch(/^Ask me anything about this answer/);
  });

  it('closed and reopened, it reads the answer again', async () => {
    const c = (await chat.openTask(db, 'sarah', 0, 'msg-priya'))!;
    await chat.askLantern(db, 'sarah', c, null);
    const l = (await msgs(c)).filter((m) => m.kind === 'lantern').pop()!;
    await chat.lanternAct(db, 'sarah', c, l.id, 'close');
    await chat.rejectCanned(db, 'sarah', c, (await answers(c))[0].id); // closed: not followed
    expect((await lantern(c)).happened).toMatch(/waiting for your review/);
    await chat.askLantern(db, 'sarah', c, null);
    const again = await lantern(c);
    expect(again.dismissed).toBe(false);
    expect(again.happened).toMatch(/^You marked \u201cHalden FX trade, 7 December\u201d not right\. Tend won\u2019t treat it as correct/);
  });

  it('a chat with a run keeps the run\u2019s Lantern', async () => {
    const c = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    const form = (await msgs(c)).find((m) => m.kind === 'form')!;
    await chat.submitForm(db, 'sarah', c, form.id);
    await chat.askLantern(db, 'sarah', c, null);
    expect((await lantern(c)).topic).toBe('run_state');
  });
});
