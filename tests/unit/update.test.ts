import { describe, it, expect, beforeAll } from 'vitest';
import { and, asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { replay, updateSkill, undoVersion, withRule } from '@/lib/skills/update';
import { mockModel } from '@/lib/ai/models';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const live = async () => (await db.select().from(schema.skills).where(eq(schema.skills.id, 'nda')))[0].liveVersion;

describe('update the skill', () => {
  it('adds a rule under Rules and bumps the version line', () => {
    const out = withRule('---\nversion: 1.3\n---\n# X\n\n## Rules\n- A.\n- B.\n', 'After-hours: red without pre-approval.', 4);
    expect(out).toContain('version: 1.4');
    expect(out).toMatch(/## Rules\n- A\.\n- B\.\n- After-hours: red without pre-approval\.\n/);
  });

  it('replays the saved answers at v1.3: all still right', async () => {
    const r = await replay(db, { skillId: 'nda', version: 3, personaId: 'sarah' });
    expect(r.total).toBe(5);
    expect(r.pass).toBe(5);
  });

  it('Halden: the FX fee edit becomes v1.4, replayed and applied, and the re-check marks the line Open; undo goes back', async () => {
    const id = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    const rv = await last(id, 'review');
    await chat.setFindingStatus(db, 'sarah', id, rv.id, 'fx', 'red');
    await chat.acceptReview(db, 'sarah', id, rv.id);
    const w = await last(id, 'wrap');
    await chat.updateSkillFromWrap(db, 'sarah', 1, id, w.id, 0);
    const offer = (await last(id, 'offer')).payload as { state: string; version: number; total: number; pass: number; rule: string };
    expect(offer).toMatchObject({ state: 'done', version: 4, total: 6, pass: 6 });
    expect(offer.rule).toMatch(/^FX breaks/);
    expect(await live()).toBe(4);
    const [v4] = await db.select().from(schema.skillVersions).where(and(eq(schema.skillVersions.skillId, 'nda'), eq(schema.skillVersions.version, 4)));
    expect(v4).toMatchObject({ status: 'live', check: 'Checked against 6 saved answers: all still right', source: 'Sarah\u2019s correction in chat', whenLabel: 'Tuesday' });
    expect(v4.body).toContain('version: 1.4');

    const id2 = await chat.startChat(db, 'mike', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'mike', id2, (await last(id2, 'form')).id);
    const p2 = (await last(id2, 'review')).payload as { version: number; findings: { check: string; status: string }[] };
    expect(p2.version).toBe(4);
    expect(p2.findings.find((f) => f.check === 'fx')?.status).toBe('red');

    await chat.undoSkillFromChat(db, 'sarah', id, (await last(id, 'offer')).id);
    expect(await live()).toBe(3);
    expect((await last(id, 'offer')).payload).toMatchObject({ state: 'undone', back: 3 });
  });

  it('holds a change that would break a pinned saved answer', async () => {
    // A model that marks everything fine breaks the pinned duplicate-fee saved answer (expected red).
    const allFine = mockModel(JSON.stringify({ findings: ['opening', 'subs', 'trades', 'fx', 'fees', 'income', 'margin', 'wires', 'ssi', 'dup', 'closing', 'stmts'].map((c) => ({ check: c, name: c, status: 'fine', note: '', line: null, quote: null })) }));
    const before = await live();
    const r = await updateSkill(db, { skillId: 'nda', rule: 'Everything is fine.', source: 'test', personaId: 'mike', whenLabel: 'Tuesday', model: allFine });
    expect(r.applied).toBe(false);
    expect(r.replay.pinnedFail).toBe(1);
    expect(await live()).toBe(before);
    const [held] = await db.select().from(schema.skillVersions).where(and(eq(schema.skillVersions.skillId, 'nda'), eq(schema.skillVersions.version, r.version)));
    expect(held.status).toBe('held');
    expect(await undoVersion(db, 'nda', r.version)).toBe(before);
  });
});
