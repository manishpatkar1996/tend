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
type Lan = { topic: string; happened: string; todo: { label: string; action?: string; href?: string }[]; why: string; runId?: number | null; dismissed?: boolean };
const lanterns = async (id: string) => (await msgs(id)).filter((m) => m.kind === 'lantern');
const form = async (id: string) => (await msgs(id)).find((m) => m.kind === 'form')!;

describe('Lantern beside the statement\u2019s questions, before Match the statement (Monday 07:15)', () => {
  it('says what Tend has done and what it waits for, then follows Match the statement', async () => {
    const c = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    await chat.askLantern(db, 'sarah', c, null);
    let l = (await lanterns(c)).pop()!.payload as Lan;
    expect(l.topic).toBe('form'); // not the general "Lantern explains what Tend is doing" panel
    expect(l.happened).toBe('Tend read Northbridge_FundA_USD_Cash_2026-12-07.pdf and checked its inputs. Nothing has been matched yet: it\u2019s waiting for you to confirm which fund it\u2019s for and which ledger account it goes to, then press Match the statement.');
    expect(l.todo.map((x) => x.label)).toEqual(['Go to the questions', 'Connect the fund ledger (read-only)', 'See the workflow\u2019s inputs']);
    expect(l.todo[0].action).toBe('form');
    expect(l.why).toMatch(/It remembers the fund you pick, so it won\u2019t ask again\. With the fund ledger connected, it finds the account itself\.$/);

    // Closed and reopened before the match: still the questions.
    const id = (await lanterns(c)).pop()!.id;
    await chat.lanternAct(db, 'sarah', c, id, 'close');
    await chat.askLantern(db, 'sarah', c, null);
    expect(((await lanterns(c)).pop()!.payload as Lan).topic).toBe('form');

    // Left open, it follows the match to the review.
    await chat.submitForm(db, 'sarah', c, (await form(c)).id);
    l = (await lanterns(c)).find((m) => m.id === id)!.payload as Lan;
    expect(l.topic).toBe('run_state');
    expect(l.happened).toBe('Tend has matched it. It\u2019s waiting for your review.');
    expect(l.todo[0].label).toBe('Go to the review');
    expect(l.runId).toEqual(expect.any(Number));
    expect(l.why).not.toMatch(/asks before/);
  });

  it('Tuesday: the fund is known, and a missing statement is pointed at', async () => {
    const c = (await chat.openTask(db, 'sarah', 1, 'in-corv'))!;
    await chat.askLantern(db, 'sarah', c, null);
    const l = (await lanterns(c)).pop()!;
    const p = l.payload as Lan;
    expect(p.happened).toBe('Tend read Halden_Prime_FundA_Cash_2026-12-08.pdf and checked its inputs. Nothing has been matched yet: it\u2019s waiting for you to confirm which ledger account it goes to, then press Match the statement. The EUR statement isn\u2019t there yet; the inputs check above says what Tend does without it.');
    expect(p.why).toMatch(/already knows the fund/);
    // After the match, Halden's own Lantern opens for the EUR statement and takes over.
    await chat.submitForm(db, 'sarah', c, (await form(c)).id);
    const all = await lanterns(c);
    expect((all.find((m) => m.id === l.id)!.payload as Lan).dismissed).toBe(true);
    expect((all.pop()!.payload as { trigger: string }).trigger).toBe('missing_input');
  });

  it('closed, then the questions answered: reopening says where the run is', async () => {
    const c = await chat.startChat(db, 'sarah', 0, { documentId: 'larkspur' });
    await chat.askLantern(db, 'sarah', c, null);
    const l = (await lanterns(c)).pop()!;
    expect((l.payload as Lan).topic).toBe('form');
    await chat.lanternAct(db, 'sarah', c, l.id, 'close');
    await chat.submitForm(db, 'sarah', c, (await form(c)).id);
    expect(((await lanterns(c)).find((m) => m.id === l.id)!.payload as Lan).topic).toBe('form'); // closed: not followed
    await chat.askLantern(db, 'sarah', c, null);
    const again = (await lanterns(c)).find((m) => m.id === l.id)!.payload as Lan;
    expect(again.dismissed).toBe(false);
    expect(again.topic).toBe('run_state');
    expect(again.happened).toBe('Tend has matched it. It\u2019s waiting for your review.');
    expect(again.todo[0].label).toBe('Go to the review');
  });

  it('with the account found in the ledger, it doesn\u2019t offer to connect it', () => {
    const h = chat.formHelp({ known: true, coupa: true }, [['Cash ledger', 'Ledger record', true, 'Found']], 'a.pdf')!;
    expect(h.happened).toBe('Tend read a.pdf and checked its inputs. Nothing has been matched yet: it\u2019s waiting for you to confirm the ledger account Tend found, then press Match the statement.');
    expect(h.todo.map((x) => x.label)).toEqual(['Go to the questions', 'See the workflow\u2019s inputs']);
    expect(h.why).not.toMatch(/connected/);
    expect(chat.formHelp({ done: true }, [], 'a.pdf')).toBeNull();
  });
});
