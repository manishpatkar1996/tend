import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { readRunsLine, runNight } from '@/lib/night';

const review = { waitingFor: { kind: 'review' } };
const ok = { waitingFor: { kind: 'ok' } };

describe('readRunsLine', () => {
  it('says what the day’s runs came to, and never calls a run nobody reviewed accepted', () => {
    expect(readRunsLine([], [])).toBe('No runs today');
    // Reviewed with nothing changed (a run then waiting for the draft's OK still counts as reviewed).
    expect(readRunsLine([{ id: 1, status: 'waiting', state: ok }], [{ runId: 1, type: 'accept' }])).toBe('1 run, accepted with no corrections');
    expect(readRunsLine([{ id: 1, status: 'done', state: {} }, { id: 2, status: 'waiting', state: ok }], [{ runId: 1, type: 'accept' }, { runId: 2, type: 'edit' }, { runId: 2, type: 'flag' }])).toBe('2 runs, 1 with corrections or flags');
    // Left waiting for review, or stopped for an answer: not accepted.
    expect(readRunsLine([{ id: 1, status: 'waiting', state: review }], [])).toBe('1 run, waiting for review');
    expect(readRunsLine([{ id: 1, status: 'needs_input', state: {} }], [])).toBe('1 run, stopped before a result');
    expect(readRunsLine([{ id: 1, status: 'waiting', state: review }, { id: 2, status: 'running', state: {} }], [])).toBe('2 runs, all waiting for review');
    expect(readRunsLine([{ id: 1, status: 'failed', state: {} }, { id: 2, status: 'needs_input', state: {} }], [])).toBe('2 runs, all stopped before a result');
    // A mix lists each part, and the parts add up to the runs.
    expect(readRunsLine(
      [{ id: 1, status: 'done', state: {} }, { id: 2, status: 'waiting', state: ok }, { id: 3, status: 'waiting', state: review }, { id: 4, status: 'needs_input', state: {} }],
      [{ runId: 1, type: 'accept' }, { runId: 2, type: 'edit' }, { runId: 9, type: 'flag' }],
    )).toBe('4 runs: 1 accepted with no corrections, 1 with corrections or flags, 1 waiting for review, 1 stopped before a result');
    // A run that failed after someone accepted it was still reviewed.
    expect(readRunsLine([{ id: 1, status: 'failed', state: {} }], [{ runId: 1, type: 'accept' }])).toBe('1 run, accepted with no corrections');
  });
});

describe('Next day with work left open', () => {
  let db: Db;
  beforeAll(async () => {
    const pdb = drizzle(new PGlite(), { schema });
    await migrate(pdb, { migrationsFolder: 'drizzle' });
    db = pdb as unknown as Db;
    await seed(db);
  });
  const last = async (id: string, kind: string) => (await db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id))).filter((m) => m.kind === kind).pop()!;

  it('Monday night says the statement left at review is waiting, not accepted; Tuesday night says Halden stopped for an answer', async () => {
    const id = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    expect(await last(id, 'review')).toBeTruthy();
    const mon = await runNight(db);
    expect(mon.steps[0]).toEqual(['Read today\u2019s runs', '1 run, waiting for review']);
    expect(mon.steps[1]).toEqual(['Sorted the signals', 'Nothing to sort']);
    await chat.openTask(db, 'sarah', 1, 'in-corv');
    const tue = await runNight(db);
    expect(tue.steps[0]).toEqual(['Read today\u2019s runs', '1 run, stopped before a result']);
  });
});
