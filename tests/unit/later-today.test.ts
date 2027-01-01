import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import { tasksFor } from '@/lib/queries';
import { runNight } from '@/lib/night';
import * as chat from '@/lib/chat/service';

// "Later today" is for today: the next morning, anything set aside is back on Today as it was.
describe('Later today across Next day', () => {
  let db: Db;
  beforeAll(async () => {
    const pdb = drizzle(new PGlite(), { schema });
    await migrate(pdb, { migrationsFolder: 'drizzle' });
    db = pdb as unknown as Db;
    await seed(db);
  });
  const row = async (personaId: string, day: number, id: string) => (await tasksFor(db, personaId, day, false, { inProgress: true })).find((r) => r.id === id);

  it('brings items set aside back the next morning, and leaves opened and not-mine items alone', async () => {
    // Monday: the aged dividend break (it carries over every day) and Mike's aged break set aside; the $1M break marked not mine; Priya's question opened.
    await db.insert(schema.startedTasks).values([
      { taskId: 'w-nw', personaId: 'sarah', state: 'later' },
      { taskId: 'm-w', personaId: 'mike', state: 'later' },
      { taskId: 'w-orb', personaId: 'sarah', state: 'not_mine' },
    ]);
    await chat.openTask(db, 'sarah', 0, 'msg-priya');
    expect((await row('sarah', 0, 'w-nw'))?.later).toBe(true);
    expect((await row('mike', 0, 'm-w'))?.later).toBe(true);

    await runNight(db);
    // Tuesday: both aged breaks are back on Today, not under Later today.
    const nw = await row('sarah', 1, 'w-nw');
    expect(nw).toBeTruthy();
    expect(nw?.later).toBe(false);
    expect((await row('mike', 1, 'm-w'))?.later).toBe(false);
    // Not mine stays hidden; what she opened keeps its mark.
    expect(await row('sarah', 1, 'w-orb')).toBeUndefined();
    const marks = await db.select().from(schema.startedTasks);
    expect(marks.map((m) => `${m.personaId}:${m.taskId}:${m.state}`).sort()).toEqual(['sarah:msg-priya:started', 'sarah:w-orb:not_mine']);
  });

  it('set aside on the last day stays set aside when the day can’t move on', async () => {
    await runNight(db); // Wednesday
    await runNight(db); // Thursday
    await db.insert(schema.startedTasks).values({ taskId: 'w-nw', personaId: 'sarah', state: 'later' });
    await runNight(db); // still Thursday
    expect((await row('sarah', 3, 'w-nw'))?.later).toBe(true);
  });
});
