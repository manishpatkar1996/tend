import { describe, it, expect, beforeEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import { ensureCreditNoteSkill } from '@/lib/chat/service';
import { forkedBy, forkerName, stuckForkLine, mapForkLine } from '@/lib/forked-by';

let db: Db;
beforeEach(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});

describe('who forked the corporate action skill', () => {
  it('is nobody before the fork, and the lines say there is no skill yet', async () => {
    expect(await forkedBy(db)).toBeNull();
    expect(stuckForkLine(null, 'alex', false)).toBe('No skill yet. Forking Match and explain cash breaks covers most of it');
  });

  it('names Sarah when she forks it, as in the story', async () => {
    await ensureCreditNoteSkill(db, 'sarah', 2);
    const by = (await forkedBy(db))!;
    expect(by).toEqual({ id: 'sarah', first: 'Sarah' });
    expect(stuckForkLine(by, 'alex', false)).toBe('Sarah forked Match corporate action breaks: feature it');
    expect(stuckForkLine(by, 'alex', true)).toBe('Sarah forked Match corporate action breaks. Featured for Operations');
    expect(forkerName(by, 'alex')).toBe('Sarah');
    expect(mapForkLine(by, 'sarah')).toBe('Uses your forked corporate action skill.');
  });

  it('names whoever forked it from New skill, not Sarah', async () => {
    await ensureCreditNoteSkill(db, 'mike', 1);
    const by = (await forkedBy(db))!;
    expect(by.first).toBe('Mike');
    expect(stuckForkLine(by, 'alex', false)).toBe('Mike forked Match corporate action breaks: feature it');
    expect(mapForkLine(by, 'sarah')).toBe('Uses Match corporate action breaks, forked by Mike.');
  });

  it('says You to the person who forked it', async () => {
    await ensureCreditNoteSkill(db, 'alex', 0);
    const by = (await forkedBy(db))!;
    expect(forkerName(by, 'alex')).toBe('You');
    expect(stuckForkLine(by, 'alex', true)).toBe('You forked Match corporate action breaks. Featured for Operations');
  });
});
