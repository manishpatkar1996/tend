import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import { allSkills } from '@/lib/queries';
import { proposeChain, applyChain } from '@/lib/skills/update';
import { versionLabel, wentLive } from '@/lib/version-status';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const learned = async () => (await allSkills(db)).find((s) => s.id === 'nda')!.learnedThisWeek;

describe('a suggested skill version is not something the skill learned', () => {
  it('reads every status in words, never the raw value', () => {
    expect(['live', 'superseded', 'proposed', 'held', 'undone', 'checking'].map(versionLabel)).toEqual(['Live', 'Earlier', 'Suggested, not live', 'Held: not applied', 'Undone', 'Being checked']);
    expect(versionLabel('something new')).toBe('Not live');
    expect(['live', 'superseded', 'proposed', 'held', 'undone'].map(wentLive)).toEqual([true, true, false, false, false]);
  });

  it('counts a night\u2019s suggestion in "Learned this week" only once it goes live', async () => {
    const before = await learned();
    const versions = await proposeChain(db, { skillId: 'nda', rules: ['FX breaks: look for a fee', 'Changed instructions: escalate'], source: 'Learned from Sarah\u2019s edit and flag', createdBy: 'night', whenLabel: 'Wednesday' });
    expect(await learned()).toBe(before); // suggested, not live (the Skills library said "Learned 2 this week")
    await applyChain(db, 'nda', versions, 'All still right');
    expect(await learned()).toBe(before + 2);
  });
});
