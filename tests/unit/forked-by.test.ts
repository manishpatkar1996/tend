import { describe, it, expect, beforeEach } from 'vitest';
import type { Db } from '@/db/client';
import { ensureCreditNoteSkill } from '@/lib/chat/service';
import { forkedBy, forkerName, stuckForkLine, mapForkLine } from '@/lib/forked-by';
import { freshDb } from './fresh-db';

let db: Db;
beforeEach(async () => {
  db = await freshDb();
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
