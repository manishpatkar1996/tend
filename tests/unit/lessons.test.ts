import { describe, it, expect, beforeEach } from 'vitest';
import { asc, eq, and } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema';
import { seed } from '@/db/seed';
import type { Db } from '@/db/client';
import * as chat from '@/lib/chat/service';
import { runNight } from '@/lib/night';
import { acceptProposal, undoProposal } from '@/lib/night/proposals';
import { cashLessons, learnedIn, lessonsInRule } from '@/lib/skills/lessons';
import { NDA_BODY_V3 } from '@/lib/skills/fixtures';
import { withRule } from '@/lib/skills/update';

const FX_RULE = 'FX breaks: look for a conversion fee on the statement before calling a break timing; a fee is red until it is booked.';
const SSI_RULE = 'Changed settlement instructions: never mark them amber and match; escalate to Treasury to verify by call-back.';

describe('cashLessons', () => {
  it('reads the lessons from the rules, not the steps above them', () => {
    expect(cashLessons(NDA_BODY_V3)).toEqual({ fx: false, ssi: false }); // the steps name an FX and a settlement instruction check
    expect(cashLessons(withRule(NDA_BODY_V3, SSI_RULE, 4))).toEqual({ fx: false, ssi: true });
    expect(cashLessons(withRule(NDA_BODY_V3, FX_RULE, 4))).toEqual({ fx: true, ssi: false });
    expect(cashLessons(withRule(withRule(NDA_BODY_V3, FX_RULE, 4), SSI_RULE, 5))).toEqual({ fx: true, ssi: true });
    expect(lessonsInRule('Dividends are matched net of withholding')).toEqual({ fx: false, ssi: false });
  });
});

let db: Db;
beforeEach(async () => {
  const p = drizzle(new PGlite(), { schema });
  await migrate(p, { migrationsFolder: 'drizzle' });
  db = p as unknown as Db;
  await seed(db);
});
const last = async (id: string, kind: string) => (await db.select().from(schema.chatMessages).where(and(eq(schema.chatMessages.chatId, id), eq(schema.chatMessages.kind, kind))).orderBy(asc(schema.chatMessages.id))).pop()!;
type Review = { version: number; findings: { check: string; status: string }[] };

/** Monday as the story has it, then Tuesday's Halden review with only the edit, only the flag, or both; then the night. */
async function tuesday(which: 'fx' | 'ssi' | 'both') {
  const m = (await chat.openTask(db, 'sarah', 0, 'in-lark'))!;
  await chat.submitForm(db, 'sarah', m, (await last(m, 'form')).id);
  await chat.acceptReview(db, 'sarah', m, (await last(m, 'review')).id);
  await runNight(db);
  const id = (await chat.openTask(db, 'sarah', 1, 'in-corv'))!;
  await chat.submitForm(db, 'sarah', id, (await last(id, 'form')).id);
  const rv = await last(id, 'review');
  if (which !== 'ssi') await chat.setFindingStatus(db, 'sarah', id, rv.id, 'fx', 'red');
  if (which !== 'fx') await chat.flagFinding(db, 'sarah', id, rv.id, 'ssi', 'Should have escalated');
  await chat.acceptReview(db, 'sarah', id, rv.id);
  return runNight(db);
}
const fixOf = async () => (await db.select().from(schema.proposals).where(and(eq(schema.proposals.personaId, 'sarah'), eq(schema.proposals.kind, 'skill_change'))))[0];
const mikeNote = async () => (await db.select().from(schema.proposals).where(and(eq(schema.proposals.personaId, 'mike'), eq(schema.proposals.kind, 'changed'))))[0]?.title;
const at = (r: Review, check: string) => r.findings.find((f) => f.check === check)?.status;

describe('a single correction on Tuesday teaches only its own lesson', () => {
  it('the flag alone: the night suggests v1.4 (not held), and it sends the instruction change to Treasury', async () => {
    const night = await tuesday('ssi');
    expect(night.steps.find((s) => s[0].startsWith('Checked against'))?.[1]).toBe('All still right. Suggested to Sarah as v1.4');
    const fix = await fixOf();
    expect(fix).toMatchObject({ status: 'open', title: 'Send changed settlement instructions to Treasury, instead of marking them Explained' });
    const r = await acceptProposal(db, 'sarah', fix.id);
    expect(r?.result).toBe('Applied as v1.4. The Halden statement was re-run and the instruction change went to Treasury.');
    const rerun = (await last(r!.chatId!, 'review')).payload as Review;
    expect(rerun.version).toBe(4);
    expect(at(rerun, 'ssi')).toBe('escalate');
    expect(at(rerun, 'fx')).toBe('amber'); // the FX fee wasn't taught
    expect(await learnedIn(db)).toEqual({ fx: null, ssi: 4 });
    expect(await mikeNote()).toBe('Match and explain cash breaks improved: changed settlement instructions go to Treasury.');
  });

  it('the edit alone: v1.4 checks for an FX fee and says nothing went to Treasury', async () => {
    await tuesday('fx');
    const r = await acceptProposal(db, 'sarah', (await fixOf()).id);
    expect(r?.result).toBe('Applied as v1.4. The Halden statement was re-run with it.');
    const rerun = (await last(r!.chatId!, 'review')).payload as Review;
    expect(at(rerun, 'fx')).toBe('red');
    expect(at(rerun, 'ssi')).toBe('amber');
    expect(await learnedIn(db)).toEqual({ fx: 4, ssi: null });
    expect(await mikeNote()).toBe('Match and explain cash breaks improved: it checks for an FX fee before calling a break timing.');
  });

  it('both, as the story does: v1.4 the FX fee, v1.5 Treasury; undo forgets both', async () => {
    await tuesday('both');
    const fix = await fixOf();
    await acceptProposal(db, 'sarah', fix.id);
    expect(await learnedIn(db)).toEqual({ fx: 4, ssi: 5 });
    expect(await mikeNote()).toBe('Match and explain cash breaks improved: it checks for an FX fee before calling a break timing, and changed settlement instructions go to Treasury.');
    await undoProposal(db, 'sarah', fix.id);
    expect(await learnedIn(db)).toEqual({ fx: null, ssi: null });
  });
});
