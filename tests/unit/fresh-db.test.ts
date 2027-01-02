import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import * as schema from '@/db/schema';
import { freshDb } from './fresh-db';

describe('freshDb', () => {
  it('gives each test its own copy of the seeded story', async () => {
    const a = await freshDb();
    const b = await freshDb();
    await a.update(schema.demoState).set({ day: 2 });
    expect((await a.select().from(schema.demoState))[0].day).toBe(2);
    expect((await b.select().from(schema.demoState))[0].day).toBe(0);
    const [chat] = await a.insert(schema.chats).values({ id: 'fresh-db-check', personaId: 'sarah', title: 'Check' }).returning();
    expect(chat.id).toBe('fresh-db-check');
    expect(await b.select().from(schema.chats).where(eq(schema.chats.id, 'fresh-db-check'))).toEqual([]);
    // Sequences come with the copy, so new rows don't collide with seeded ones.
    const seeded = await a.select({ id: schema.chatMessages.id }).from(schema.chatMessages);
    const [msg] = await a.insert(schema.chatMessages).values({ chatId: 'fresh-db-check', personaId: 'sarah', kind: 'user' }).returning();
    expect(seeded.every((m) => m.id < msg.id)).toBe(true);
  });

  it('is what every test file uses (building a database per test took about 2 s)', () => {
    const dir = path.join(process.cwd(), 'tests/unit');
    // db.test.ts checks the migrations and the seed themselves, so it builds its own.
    const own = readdirSync(dir).filter((f) => f.endsWith('.test.ts') && f !== 'db.test.ts' && /new PGlite\(/.test(readFileSync(path.join(dir, f), 'utf8')));
    expect(own).toEqual([]);
  });
});
