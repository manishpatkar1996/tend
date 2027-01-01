// A re-run in the same chat (Wednesday's accepted fix re-runs Halden where it was first matched) is its own run: the
// custodian query drafted for the earlier run doesn't count for it. Until run 80 it did, so after she accepted the
// re-run the chat hid its Draft a custodian query, a typed ask and Lantern's button did nothing, and the run waited forever.
import { describe, it, expect, beforeEach } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { proposeChain, applyChain } from '@/lib/skills/update';
import { draftShown, sinceLatestReview } from '@/lib/chat/draft-shown';

let db: Db;
beforeEach(async () => {
  const pdb = drizzle(new PGlite(), { schema });
  await migrate(pdb, { migrationsFolder: 'drizzle' });
  db = pdb as unknown as Db;
  await seed(db);
});
const msgs = async (id: string) => db.select().from(schema.chatMessages).where(eq(schema.chatMessages.chatId, id)).orderBy(asc(schema.chatMessages.id));
const runOf = async (id: string) => {
  const [c] = await db.select().from(schema.chats).where(eq(schema.chats.id, id));
  return (await db.select().from(schema.runs).where(eq(schema.runs.id, c.runId!)))[0];
};

/** Tuesday's Halden statement matched, accepted and its query drafted; then the night's fix accepted and Halden re-run. */
async function reRunAfterDraft() {
  const c = await chat.startChat(db, 'sarah', 1, { documentId: 'corvane', text: 'Check this' });
  await chat.submitForm(db, 'sarah', c, (await msgs(c)).find((m) => m.kind === 'form')!.id);
  await chat.acceptReview(db, 'sarah', c, (await msgs(c)).find((m) => m.kind === 'review')!.id);
  await chat.emailVendor(db, 'sarah', c);
  expect((await runOf(c)).status).toBe('done');
  const versions = await proposeChain(db, { skillId: 'nda', rules: ['FX breaks: look for a fee', 'Changed instructions: escalate'], source: 'Learned from Sarah\u2019s edit and flag', createdBy: 'night', whenLabel: 'Wednesday' });
  await applyChain(db, 'nda', versions, 'All still right');
  await chat.rerunWithLiveSkill(db, 'sarah', 'corvane');
  return c;
}

describe('the custodian query after a re-run in the same chat', () => {
  it('counts only a draft after the latest review', () => {
    expect(draftShown([])).toBe(false);
    expect(draftShown([{ kind: 'review' }, { kind: 'wrap' }, { kind: 'draft' }])).toBe(true);
    expect(draftShown([{ kind: 'review' }, { kind: 'draft' }, { kind: 'note' }, { kind: 'review' }])).toBe(false);
    expect(draftShown([{ kind: 'review' }, { kind: 'draft' }, { kind: 'review' }, { kind: 'wrap' }, { kind: 'draft' }])).toBe(true);
    expect(sinceLatestReview([{ kind: 'note' }, { kind: 'review' }, { kind: 'wrap' }]).map((m) => m.kind)).toEqual(['wrap']);
    expect(sinceLatestReview([{ kind: 'note' }]).map((m) => m.kind)).toEqual(['note']);
  });

  it('the re-run drafts its own query once she accepts it, and finishes', async () => {
    const c = await reRunAfterDraft();
    expect(draftShown(await msgs(c))).toBe(false);
    expect(await chat.draftReady(db, c)).toBe(false); // waiting for her review first
    const rv = (await msgs(c)).filter((m) => m.kind === 'review').pop()!;
    await chat.acceptReview(db, 'sarah', c, rv.id);
    const run = await runOf(c);
    expect(run.status).toBe('waiting');
    expect(await chat.draftReady(db, c)).toBe(true);

    await chat.emailVendor(db, 'sarah', c);
    expect((await msgs(c)).filter((m) => m.kind === 'draft')).toHaveLength(2);
    expect((await runOf(c)).status).toBe('done');
    // Once is enough: a second press adds nothing.
    await chat.emailVendor(db, 'sarah', c);
    expect((await msgs(c)).filter((m) => m.kind === 'draft')).toHaveLength(2);
    expect(await chat.draftReady(db, c)).toBe(false);
  });

  it('a typed ask after accepting the re-run shows its draft', async () => {
    const c = await reRunAfterDraft();
    await chat.acceptReview(db, 'sarah', c, (await msgs(c)).filter((m) => m.kind === 'review').pop()!.id);
    await chat.sendInChat(db, 'sarah', 2, c, { text: 'Draft the custodian query' });
    const after = await msgs(c);
    expect(after.filter((m) => m.kind === 'draft')).toHaveLength(2);
    expect(after.at(-1)!.kind).toBe('draft');
    expect((await runOf(c)).status).toBe('done');
  });

  it('Lantern opened by hand after accepting the re-run offers the draft, and pressing it drafts', async () => {
    const c = await reRunAfterDraft();
    await chat.acceptReview(db, 'sarah', c, (await msgs(c)).filter((m) => m.kind === 'review').pop()!.id);
    await chat.askLantern(db, 'sarah', c, null);
    const lan = (await msgs(c)).filter((m) => m.kind === 'lantern' && !(m.payload as { dismissed?: boolean }).dismissed).pop()!;
    expect((lan.payload as { todo: { label: string }[] }).todo.map((x) => x.label)).toContain('Draft a custodian query');
    await chat.lanternAct(db, 'sarah', c, lan.id, 'draft');
    expect((await msgs(c)).filter((m) => m.kind === 'draft')).toHaveLength(2);
    expect((await runOf(c)).status).toBe('done');
  });
});
