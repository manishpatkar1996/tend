import { describe, it, expect, beforeAll } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;

describe('corporate action fork', () => {
  it('forks the cash skill, adds it to Corporate action breaks, matches the notice and saves an answer', async () => {
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    const ws = await last(id, 'wrongskill');
    await chat.forkCreditNote(db, 'sarah', 2, id, ws.id);
    const [k] = await db.select().from(schema.skills).where(eq(schema.skills.id, 'license'));
    expect(k).toMatchObject({ name: 'Match corporate action breaks', isNew: true, liveVersion: 1 });
    const step = (await db.select().from(schema.workflowSteps).where(eq(schema.workflowSteps.workflowId, 'lic'))).find((x) => x.name === 'Match the corporate action');
    expect(step).toMatchObject({ kind: 'skill', skillId: 'license' });
    expect((await db.select().from(schema.twins).where(eq(schema.twins.personaId, 'sarah')))[0].toolkit).toContain('license');
    await chat.checkCreditNote(db, 'sarah', 2, id);
    const rv = await last(id, 'review');
    const p = rv.payload as unknown as chat.ReviewPayload;
    expect(p.skillId).toBe('license');
    expect(p.findings.map((f) => f.check)).toEqual(['event', 'dup', 'original', 'amount', 'refund', 'period', 'curr']);
    expect(p.findings.every((f) => f.quoteOk)).toBe(true);
    await chat.acceptReview(db, 'sarah', id, rv.id);
    expect((await db.select().from(schema.keepers).where(eq(schema.keepers.skillId, 'license')))).toHaveLength(1);
    expect(((await last(id, 'note')).payload as { text: string }).text).toMatch(/Book the corporate action in the ledger/);
  });
});
