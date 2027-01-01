import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { liveCoach, tasksFor, triedSkills } from '@/lib/queries';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});

const markup = { id: 'markup', name: 'Match position breaks' };
const TIP = 'You haven\u2019t tried Match position breaks. Position files took you about 40 minutes each last week.';

describe('Today tips follow what she has tried', () => {
  it('drops "You haven\u2019t tried" only once she has had an answer from that skill', () => {
    expect(liveCoach(TIP, markup, new Set())).toBe(TIP);
    expect(liveCoach(TIP, markup, new Set(['markup']))).toBe('Position files took you about 40 minutes each last week.');
    expect(liveCoach(TIP, markup, new Set(['nda']))).toBe(TIP);
    // Other tips, and a tip about another skill, stay as they are.
    expect(liveCoach('Halden statements carry more FX than Northbridge\u2019s.', { id: 'nda', name: 'Match and explain cash breaks' }, new Set(['nda']))).toBe('Halden statements carry more FX than Northbridge\u2019s.');
    expect(liveCoach('You haven\u2019t tried Match position breaks.', markup, new Set(['markup']))).toBeNull();
    expect(liveCoach(null, markup, new Set(['markup']))).toBeNull();
  });

  it('seeded history doesn\u2019t count as trying a skill', async () => {
    expect([...(await triedSkills(db, 'sarah'))]).toEqual([]);
    const tue = (await tasksFor(db, 'sarah', 1, false)).find((r) => r.id === 'in-bw-tue');
    expect(tue?.coach).toBe(TIP);
  });

  it('after Monday\u2019s position file, Tuesday\u2019s and Wednesday\u2019s stop saying she hasn\u2019t tried it', async () => {
    await chat.openTask(db, 'sarah', 0, 'in-bw');
    expect(await triedSkills(db, 'sarah')).toContain('markup');
    for (const [day, id] of [[1, 'in-bw-tue'], [2, 'in-bw-wed']] as const) {
      const row = (await tasksFor(db, 'sarah', day, false)).find((r) => r.id === id);
      expect(row?.coach).toBe('Position files took you about 40 minutes each last week.');
    }
    // Only her own answers count.
    expect(await triedSkills(db, 'mike')).not.toContain('markup');
  });
});
