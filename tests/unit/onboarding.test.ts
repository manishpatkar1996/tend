import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { statementToTry, tasksFor } from '@/lib/queries';
import { newWork, saveSetup, spottedWork } from '@/lib/setup';
import D from '@/db/seed-data.json';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});

describe('setup: the statement to try', () => {
  it('is that day\u2019s statement, or the match Tend made on its own', async () => {
    expect(await statementToTry(db, 'sarah', 0, false)).toEqual({ taskId: 'in-lark', chatId: null, label: 'Try this morning\u2019s statement', workflowId: 'nda' });
    expect((await statementToTry(db, 'sarah', 1, false))?.taskId).toBe('in-corv');
    expect((await statementToTry(db, 'sarah', 2, false))?.taskId).toBe('in-kes');
    expect(await statementToTry(db, 'sarah', 2, true)).toEqual({ taskId: 'rd-kes', chatId: null, label: 'Review this morning\u2019s match', workflowId: 'nda' });
    expect((await statementToTry(db, 'sarah', 3, true))?.label).toBe('Review this morning\u2019s match');
    // Thursday with On its own off still has statements to match.
    expect(await statementToTry(db, 'sarah', 3, false)).toEqual({ taskId: 'in-sab', chatId: null, label: 'Try this morning\u2019s statement', workflowId: 'nda' });
    // Alex has no statements to match.
    expect(await statementToTry(db, 'alex', 0, false)).toBeNull();
  });

  it('goes back to a statement already open, and offers nothing once it\u2019s done', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    expect(await statementToTry(db, 'sarah', 0, false)).toEqual({ taskId: 'in-lark', chatId: id, label: 'Continue this morning\u2019s statement', workflowId: 'nda' });
    const last = async (kind: string) => (await db.query.chatMessages.findMany({ where: (m, { eq }) => eq(m.chatId, id) })).filter((m) => m.kind === kind).pop()!;
    await chat.submitForm(db, 'sarah', id, (await last('form')).id);
    await chat.acceptReview(db, 'sarah', id, (await last('review')).id);
    await chat.emailVendor(db, 'sarah', id);
    expect(await statementToTry(db, 'sarah', 0, false)).toBeNull();
  });
});

describe('Today on Thursday', () => {
  const titles = async (autoRun: boolean) => (await tasksFor(db, 'sarah', 3, autoRun)).filter((r) => r.workflowId === 'nda' && (r.type === 'nda' || r.type === 'ready')).map((r) => `${r.grp}: ${r.title}`);

  it('lists the day\u2019s two statements whether or not On its own is on', async () => {
    expect(await titles(true)).toEqual(['ready: Northbridge Custody: Fund A cash statement', 'ready: Halden Prime: Fund A cash statement']);
    expect(await titles(false)).toEqual(['needs: Halden Prime: Fund A cash statement', 'needs: Northbridge Custody: Fund A cash statement']);
  });

  it('keeps Thursday\u2019s statements after Wednesday\u2019s are done', async () => {
    // Wednesday: review the match Tend made on its own, and open the statement by hand.
    const ready = (await chat.openTask(db, 'sarah', 2, 'rd-kes'))!;
    const card = (await db.query.chatMessages.findMany({ where: (m, { eq }) => eq(m.chatId, ready) })).find((m) => m.kind === 'canned')!;
    await chat.acceptCanned(db, 'sarah', ready, card.id);
    await chat.openTask(db, 'sarah', 2, 'in-kes');
    expect((await tasksFor(db, 'sarah', 2, true)).map((r) => r.id)).not.toContain('rd-kes');
    expect(await titles(true)).toHaveLength(2);
    expect(await titles(false)).toHaveLength(2);
  });

  it('gives each day\u2019s statement its own id, so finishing one day\u2019s never hides another\u2019s', () => {
    const rows = (D.tasks as { persona: string; day: number; id: string; type: string; wf?: string }[]).filter((r) => r.persona === 'sarah' && r.wf === 'nda' && (r.type === 'nda' || r.type === 'ready'));
    const days = new Map<string, Set<number>>();
    for (const r of rows) days.set(r.id, (days.get(r.id) ?? new Set()).add(r.day));
    expect([...days].filter(([, d]) => d.size > 1).map(([id]) => id)).toEqual([]);
  });

  it('repeats an id across days only for an item that carries over, for every person', () => {
    // Today hides an opened task by its id alone, so a new day's statement or file needs its own id.
    const carriesOver = new Set(['w-nw', 'w-orb', 'fu-lark', 'm-w', 'a-sum', 'a-lic', 'a-mk', 'a-stk']);
    const days = new Map<string, Set<number>>();
    for (const r of D.tasks as { persona: string; day: number; id: string }[]) {
      const key = `${r.persona}/${r.id}`;
      days.set(key, (days.get(key) ?? new Set()).add(r.day));
    }
    expect([...days].filter(([key, d]) => d.size > 1 && !carriesOver.has(key.split('/')[1])).map(([key]) => key)).toEqual([]);
  });
});

describe('Today across the week', () => {
  const daily = async (day: number) => (await tasksFor(db, 'mike', day, false)).filter((r) => r.type === 'nda' || r.type === 'markup').map((r) => r.title);

  it('keeps each day\u2019s Fund C statement and position file after Monday\u2019s are opened', async () => {
    const monday = (await tasksFor(db, 'mike', 0, false)).filter((r) => r.type === 'nda' || r.type === 'markup');
    expect(monday).toHaveLength(2);
    for (const r of monday) await chat.openTask(db, 'mike', 0, r.id);
    expect(await daily(0)).toEqual([]);
    for (const day of [1, 2, 3]) expect(await daily(day)).toEqual(['Northbridge Custody: Fund C cash statement', 'Northbridge position file for Fund C']);
  });

  it('keeps Sarah\u2019s Tuesday and Wednesday position files after Monday\u2019s is opened', async () => {
    await chat.openTask(db, 'sarah', 0, 'in-bw');
    expect((await tasksFor(db, 'sarah', 1, false)).map((r) => r.title)).toContain('Northbridge positions, follow-up 1');
    expect((await tasksFor(db, 'sarah', 2, false)).map((r) => r.title)).toContain('Northbridge positions, follow-up 2');
  });
});

describe('setup: the work she adds', () => {
  it('keeps only new work: not a workflow she has, not typed twice, at most five', () => {
    expect(newWork(['Settlement instruction changes', ' settlement  instruction changes ', 'position breaks', 'Broker commission checks'], ['Daily cash breaks', 'Position breaks'])).toEqual(['Settlement instruction changes', 'Broker commission checks']);
    expect(newWork(['a', 'b', 'c', 'd', 'e', 'f'], [])).toHaveLength(5);
    expect(newWork(['', '   '], [])).toEqual([]);
  });

  it('never adds a second workflow of the same name, even when setup is finished twice', async () => {
    const pdb = drizzle(new PGlite(), { schema });
    await migrate(pdb, { migrationsFolder: 'drizzle' });
    const fresh = pdb as unknown as Db;
    await seed(fresh);
    const names = async () => (await fresh.query.workflows.findMany({ where: (w, { eq }) => eq(w.ownerId, 'sarah') })).map((w) => w.name).sort();
    const before = await names();
    await saveSetup(fresh, 'sarah', { notMine: [], added: ['Cash forecast for Treasury', 'Position breaks'] });
    expect(await names()).toEqual([...before, 'Cash forecast for Treasury'].sort());
    // Back to setup after finishing it (the browser's Back button), the same work typed again.
    await saveSetup(fresh, 'sarah', { notMine: [], added: ['cash forecast for treasury'] });
    expect((await names()).filter((n) => n === 'Cash forecast for Treasury')).toHaveLength(1);
    expect((await fresh.query.twins.findFirst({ where: (t, { eq }) => eq(t.personaId, 'sarah') }))?.onboarded).toBe(true);
  });

  it('doesn\u2019t add work Tend already spotted as a second, empty workflow', async () => {
    const pdb = drizzle(new PGlite(), { schema });
    await migrate(pdb, { migrationsFolder: 'drizzle' });
    const fresh = pdb as unknown as Db;
    await seed(fresh);
    // Monday: Settlement instruction changes is spotted; Broker commission checks isn't spotted until Wednesday.
    expect((await spottedWork(fresh, 'sarah', 0)).map((w) => w.name)).toEqual(['Settlement instruction changes']);
    await saveSetup(fresh, 'sarah', { notMine: [], added: ['settlement instruction changes', 'Broker commission checks'] });
    const mine = (await fresh.query.workflows.findMany({ where: (w, { eq }) => eq(w.ownerId, 'sarah') })).map((w) => w.name);
    expect(mine).not.toContain('settlement instruction changes');
    expect(mine.filter((n) => n.toLowerCase() === 'settlement instruction changes')).toHaveLength(0);
    expect(mine).toContain('Broker commission checks');
    // The spotted suggestion is still there to set up.
    expect((await spottedWork(fresh, 'sarah', 0)).map((w) => w.id)).toEqual(['vsetup']);
  });
});
