// What the chat model reads: every card the chat shows becomes text, with names rather than internal ids.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { chatMessagesFor } from '@/lib/chat/reply';

let db: Db;
beforeAll(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const seen = async (id: string) => JSON.stringify(await chatMessagesFor(db, id));

describe('what the chat model reads', () => {
  it('every kind of card the chat service adds has a line for the model', () => {
    const service = readFileSync('src/lib/chat/service.ts', 'utf8');
    const reply = readFileSync('src/lib/chat/reply.ts', 'utf8');
    const kinds = new Set([...service.matchAll(/add\(db, [\w.]+, personaId, '(\w+)'/g)].map((x) => x[1]));
    expect(kinds.size).toBeGreaterThan(10);
    const missing = [...kinds].filter((k) => !['user', 'assistant'].includes(k) && !reply.includes(`case '${k}':`));
    expect(missing).toEqual([]);
  });

  it('a correction that updates the skill, and its undo, reach the model', async () => {
    const id = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane' });
    await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
    const rv = await last(id, 'review');
    await chat.setFindingStatus(db, 'sarah', id, rv.id, 'fx', 'red');
    await chat.acceptReview(db, 'sarah', id, rv.id);
    await chat.updateSkillFromWrap(db, 'sarah', 1, id, (await last(id, 'wrap')).id, 0);
    let text = await seen(id);
    expect(text).toMatch(/Skill updated from the person's correction: Match and explain cash breaks v1\.4, rule added: \\"FX breaks/);
    expect(text).toContain('Checked against 6 saved answers: 6 still right.');
    await chat.undoSkillFromChat(db, 'sarah', id, (await last(id, 'offer')).id);
    text = await seen(id);
    expect(text).toContain('Skill change undone by the person: Match and explain cash breaks is back to v1.3.');
    expect(text).not.toContain('Skill updated from');
  });

  it('the fork and the corporate action review name the new skill; picks name the workflow, not its id', async () => {
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    await chat.forkCreditNote(db, 'sarah', 2, id, (await last(id, 'wrongskill')).id);
    await chat.checkCreditNote(db, 'sarah', 2, id);
    const text = await seen(id);
    expect(text).toContain('[Forked Match and explain cash breaks into Match corporate action breaks v1.1, which now does step 2, Match the corporate action, in the Corporate action breaks workflow.');
    expect(text).toMatch(/\[Review: Match corporate action breaks v1\.1 on [^\]]*notice\./);
    expect(text).not.toMatch(/Review: Match and explain cash breaks/);

    const picked = await chat.startChat(db, 'sarah', 2, { workflowId: 'lic' });
    const p = await seen(picked);
    expect(p).toContain('(chose the workflow Corporate action breaks)');
    expect(p).not.toContain('(chose the workflow lic)');
    const skill = await chat.startChat(db, 'sarah', 2, { skillId: 'reply' });
    expect(await seen(skill)).toContain('(chose the skill Draft a custodian query)');
  });

  it('a single skill\u2019s answer reaches the model with what the person said about it', async () => {
    const id = (await chat.openTask(db, 'sarah', 3, 'in-sab'))!;
    expect(await seen(id)).toMatch(/\[Halden Prime: Fund A cash statement\]/);
    await chat.rejectCanned(db, 'sarah', id, (await last(id, 'canned')).id);
    expect(await seen(id)).toContain('[Halden Prime: Fund A cash statement, marked not right by the person: don\u2019t treat it as correct; tonight\u2019s run looks at it]');
    const ok = (await chat.openTask(db, 'sarah', 3, 'in-kes-thu'))!;
    await chat.acceptCanned(db, 'sarah', ok, (await last(ok, 'canned')).id);
    expect(await seen(ok)).toContain('[Northbridge Custody: Fund A cash statement, accepted]');
  });

  it('a wire routed to Treasury reaches the model', async () => {
    const id = await chat.startChat(db, 'mike', 1, { documentId: 'corvane' });
    await db.insert(schema.chatMessages).values({ chatId: id, personaId: 'mike', kind: 'esc', payload: {} });
    expect(await seen(id)).toContain('Routed to Treasury');
  });
});
