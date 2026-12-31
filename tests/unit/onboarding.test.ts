import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { statementToTry, tasksFor } from '@/lib/queries';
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
    expect(await statementToTry(db, 'sarah', 0, false)).toEqual({ taskId: 'in-lark', chatId: null, label: 'Try this morning\u2019s statement' });
    expect((await statementToTry(db, 'sarah', 1, false))?.taskId).toBe('in-corv');
    expect((await statementToTry(db, 'sarah', 2, false))?.taskId).toBe('in-kes');
    expect(await statementToTry(db, 'sarah', 2, true)).toEqual({ taskId: 'rd-kes', chatId: null, label: 'Review this morning\u2019s match' });
    expect((await statementToTry(db, 'sarah', 3, true))?.label).toBe('Review this morning\u2019s match');
    // Thursday with On its own off still has statements to match.
    expect(await statementToTry(db, 'sarah', 3, false)).toEqual({ taskId: 'in-sab', chatId: null, label: 'Try this morning\u2019s statement' });
    // Alex has no statements to match.
    expect(await statementToTry(db, 'alex', 0, false)).toBeNull();
  });

  it('goes back to a statement already open, and offers nothing once it\u2019s done', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    expect(await statementToTry(db, 'sarah', 0, false)).toEqual({ taskId: 'in-lark', chatId: id, label: 'Continue this morning\u2019s statement' });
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
});
