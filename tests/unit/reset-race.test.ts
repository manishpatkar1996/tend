import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import * as schema from '@/db/schema';
import { seed, resetDemo } from '@/db/seed';
import type { Db } from '@/db/client';
import { readSessionRows, whenSeeded } from '@/lib/seeded';

// A page opened in another tab while someone presses Reset used to read half-seeded tables ("persona" undefined).
describe('pages opened during a reset', () => {
  let db: Db;
  beforeAll(async () => {
    const pdb = drizzle(new PGlite(), { schema });
    await migrate(pdb, { migrationsFolder: 'drizzle' });
    db = pdb as unknown as Db;
    await seed(db);
  });

  it('would read an empty story straight after the truncate', async () => {
    const reset = resetDemo(db); // the truncate is sent first; reads sent now run before the seed's inserts
    const all = await db.select().from(schema.personas);
    expect(all.find((p) => p.id === 'sarah')).toBeUndefined();
    await reset;
  });

  it('waits for the seed and reads the session once it is back', async () => {
    await db.update(schema.demoState).set({ day: 2 }).where(eq(schema.demoState.id, 1));
    const reset = resetDemo(db);
    const rows = await readSessionRows(db, 'sarah', { everyMs: 20 });
    expect(rows.persona?.first).toBe('Sarah');
    expect(rows.twin?.personaId).toBe('sarah');
    expect(rows.state?.day).toBe(0); // Monday again, not the day before the reset
    expect(rows.all).toHaveLength(3);
    await reset;
  });

  it('whenSeeded waits until the story is loaded', async () => {
    const reset = resetDemo(db);
    expect(await whenSeeded(db, { everyMs: 20 })).toBe(true);
    expect((await db.select().from(schema.tasks)).length).toBeGreaterThan(0);
    expect((await db.select().from(schema.runs)).length).toBeGreaterThan(0);
    await reset;
  });

  it('gives up after the timeout instead of hanging on an empty database', async () => {
    await db.delete(schema.demoState);
    const t = Date.now();
    expect(await whenSeeded(db, { timeoutMs: 100, everyMs: 20 })).toBe(false);
    const rows = await readSessionRows(db, 'sarah', { timeoutMs: 100, everyMs: 20 });
    expect(rows.state).toBeUndefined();
    expect(rows.persona?.first).toBe('Sarah');
    expect(Date.now() - t).toBeLessThan(2000);
    await resetDemo(db);
  });
});
