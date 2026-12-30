import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { statementToTry } from '@/lib/queries';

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
