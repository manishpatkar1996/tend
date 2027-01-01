// The Larch split notice's chat (Wednesday). Match and explain cash breaks turns the notice down, and the chat offers the
// fork. Until run 85 its own suggested question "Which workflow fits this?" said to type @ and run Corporate action breaks
// here, which stops at a step with no skill (and after the fork asks for the notice again), "Summarise where this stands"
// said nothing had run, and the live model and the @ picker were told the workflow's match step had a skill.
import { describe, it, expect, beforeEach } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { replyToChat, mockReply } from '@/lib/chat/reply';
import { composerData } from '@/lib/queries';

let db: Db;
beforeEach(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const last = async (id: string, kind: string) => (await msgs(id)).filter((m) => m.kind === kind).pop()!;
const ask = async (id: string, text: string) => {
  await chat.sendInChat(db, 'sarah', 2, id, { text });
  return ((await replyToChat(db, 'sarah', id))!.payload as { text: string }).text;
};
const ca = async () => (await composerData(db, 'sarah', ['nda'])).workflows.find((w) => w.name === 'Corporate action breaks')!;
const caSteps = async () => (await ca()).steps;

describe('the corporate action notice chat', () => {
  it('tells the model and the @ picker which step has no skill yet, until the fork', async () => {
    expect(await caSteps()).toEqual(['Match the corporate action (no skill yet)']);
    expect((await ca()).gap).toBe(true);
    expect((await composerData(db, 'sarah', ['nda'])).workflows.find((w) => w.name === 'Daily cash breaks')!.steps).toEqual(['Match and explain the breaks', 'Draft custodian queries']);
    await chat.ensureCreditNoteSkill(db, 'sarah', 2);
    expect(await caSteps()).toEqual(['Match the corporate action']);
    expect((await ca()).gap).toBe(false);
  });

  it('answers which workflow fits, and where it stands, before the fork, after it and after the match', async () => {
    const id = (await chat.openTask(db, 'sarah', 2, 'in-lic'))!;
    const before = await ask(id, 'Which workflow fits this?');
    expect(before).toMatch(/^Corporate action breaks, but no skill does its match step yet, so a run would stop there\./);
    expect(before).toContain('Press Fork Match and explain cash breaks into a corporate action skill above');
    expect(before).not.toMatch(/Type @/);
    const where = await ask(id, 'Summarise where this stands');
    expect(where).toMatch(/^Nothing is matched yet\. Match and explain cash breaks stopped because this is a corporate action/);
    expect(where).not.toMatch(/Nothing has run/);

    await chat.forkCreditNote(db, 'sarah', 2, id, (await last(id, 'wrongskill')).id);
    const after = await ask(id, 'Which workflow fits this?');
    expect(after).toBe('Corporate action breaks, and Match corporate action breaks now does its match step. Press Match the corporate action with it above to match this notice.');
    expect(await ask(id, 'Summarise where this stands')).toMatch(/^Nothing is matched yet\. Match corporate action breaks is ready for this notice: press Match the corporate action with it above/);

    await chat.checkCreditNote(db, 'sarah', 2, id);
    expect(await ask(id, 'Which workflow fits this?')).toBe('Corporate action breaks. Match corporate action breaks has matched this notice: the review is above.');
    expect(await ask(id, 'Summarise where this stands')).toMatch(/lines matched, .* explained, 0 open\. The review is waiting for you to accept it\./);
  });

  it('leaves statement chats and chats with no document as they were', () => {
    const base = { title: 'Chat', hasDraft: false, workflowStarted: false, workflows: ['Daily cash breaks', 'Corporate action breaks'] };
    expect(mockReply('Summarise where this stands', base)).toMatch(/^Nothing has run in this chat yet/);
    const doc = { title: 'Statement', who: 'Northbridge Custody', kind: 'statement', lines: [] as [number, string, string][] };
    expect(mockReply('Which workflow fits this?', { ...base, doc })).toMatch(/^Daily cash breaks\. .* Type @ and pick it/);
  });
});
