import { describe, it, expect, beforeAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed, resetDemo } from '@/db/seed';
import type { Db } from '@/db/client';

let db: Db;
const count = async (table: string) => {
  const r = (await db.execute(sql.raw(`select count(*)::int as n from ${table}`))) as unknown as { rows: { n: number }[] };
  return r.rows[0].n;
};

beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});

describe('seed', () => {
  it('loads the demo story', async () => {
    expect(await count('personas')).toBe(3);
    expect(await count('skills')).toBe(15);
    expect(await count('workflows')).toBe(6);
    expect(await count('documents')).toBe(7); // 3 story documents + 4 saved statements
    expect(await count('tasks')).toBeGreaterThan(40);
  });
  it('gives the cash breaks workflow five steps with a gate on your review', async () => {
    const steps = await db.select().from(schema.workflowSteps).where(sql`workflow_id = 'nda'`).orderBy(schema.workflowSteps.position);
    expect(steps.map((s) => s.kind)).toEqual(['tend', 'skill', 'you', 'skill', 'you']);
    expect(steps[2].gate).toBe(true);
    expect(steps[3].whenText).toMatch(/open or needs confirming/);
  });
  it('has Monday tasks for Sarah starting with the Northbridge statement', async () => {
    const rows = await db.select().from(schema.tasks).where(sql`persona_id = 'sarah' and day = 0`).orderBy(schema.tasks.position);
    expect(rows[0].title).toBe('Northbridge Custody: Fund A cash statement');
    expect(rows[0].documentId).toBe('larkspur');
  });
  it('resets cleanly', async () => {
    await resetDemo(db);
    expect(await count('personas')).toBe(3);
  });
});
