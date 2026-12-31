import { describe, it, expect, beforeAll, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { asc, eq } from 'drizzle-orm';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import { workflowDetail } from '@/lib/queries';

// The server actions read the person from a cookie and the database from `getDb`: stand both in.
const state = vi.hoisted(() => ({ db: null as unknown, persona: 'sarah' }));
vi.mock('@/db/client', () => ({ getDb: async () => state.db }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (n: string) => (n === 'tend_persona' ? { value: state.persona } : undefined), set: () => {} }) }));
vi.mock('next/cache', () => ({ refresh: () => {}, revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({ redirect: () => {}, notFound: () => {} }));

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
  state.db = db;
});

const stepNames = async (id: string) => (await db.select({ name: schema.workflowSteps.name }).from(schema.workflowSteps).where(eq(schema.workflowSteps.workflowId, id)).orderBy(asc(schema.workflowSteps.position))).map((s) => s.name);
const oneStep = [{ name: 'Only step', kind: 'you', skillId: null, description: '', whenText: '', produces: '', gate: true }];

describe('a workflow only its owner changes', () => {
  it('the page knows whose workflow it is', async () => {
    const mine = await workflowDetail(db, 'nda', 'sarah', 0);
    expect(mine).toMatchObject({ own: true, ownerFirst: 'Sarah' });
    // Mike runs Daily cash breaks for Fund C; it's still Sarah's.
    expect(await workflowDetail(db, 'nda', 'mike', 0)).toMatchObject({ own: false, ownerFirst: 'Sarah' });
    expect(await workflowDetail(db, 'nda', 'alex', 0)).toMatchObject({ own: false, ownerFirst: 'Sarah' });
  });

  it('someone else can’t rewrite its steps or change its settings', async () => {
    const { saveWorkflowSteps, setPrepareAhead, addInputRule } = await import('@/app/actions');
    const before = await stepNames('nda');
    const [w0] = await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'nda'));
    state.persona = 'alex';
    await saveWorkflowSteps('nda', oneStep);
    await setPrepareAhead('nda', !w0.prepareAhead);
    await addInputRule('nda', 'A rule from Alex');
    expect(await stepNames('nda')).toEqual(before);
    const [w1] = await db.select().from(schema.workflows).where(eq(schema.workflows.id, 'nda'));
    expect(w1.prepareAhead).toBe(w0.prepareAhead);
    expect(w1.inputRules).toEqual(w0.inputRules);
  });

  it('the owner can', async () => {
    const { saveWorkflowSteps } = await import('@/app/actions');
    state.persona = 'sarah';
    await saveWorkflowSteps('payq', oneStep);
    expect(await stepNames('payq')).toEqual(['Only step']);
  });
});
