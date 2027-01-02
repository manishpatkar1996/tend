// The two Halden lessons Match and explain cash breaks can learn (docs/SPEC-V2.md section 15). Which version learns which
// depends on what Sarah corrected: both make v1.4 the FX fee and v1.5 Treasury, but a flag alone makes v1.4 Treasury and an
// edit alone makes v1.4 the FX fee. So read the rules, never the version number.
import { and, eq, inArray, lte } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';

export type CashLessons = { fx: boolean; ssi: boolean };

const FX = /conversion fee|fx fee/i;
const SSI = (s: string) => /settlement instructions/i.test(s) && /treasury/i.test(s);

/** Which lessons one rule (a version's change) teaches. */
export const lessonsInRule = (rule: string): CashLessons => ({ fx: FX.test(rule), ssi: SSI(rule) });

/** Which lessons a SKILL.md body has, from the lines under "## Rules" (the steps above name checks, not lessons). */
export function cashLessons(body: string): CashLessons {
  const rules = body.split(/\n## Rules\n/)[1] ?? '';
  const lines = rules.split('\n').filter((l) => l.startsWith('- '));
  return { fx: lines.some((l) => FX.test(l)), ssi: lines.some(SSI) };
}

/** The version each lesson went live in, among the versions the live one builds on (undone and held ones don't count). */
export async function learnedIn(db: Db, skillId = 'nda'): Promise<{ fx: number | null; ssi: number | null }> {
  const [skill] = await db.select().from(t.skills).where(eq(t.skills.id, skillId));
  if (!skill) return { fx: null, ssi: null };
  const rows = await db.select().from(t.skillVersions).where(and(eq(t.skillVersions.skillId, skillId), lte(t.skillVersions.version, skill.liveVersion), inArray(t.skillVersions.status, ['live', 'superseded'])));
  const first = (k: keyof CashLessons) => rows.filter((v) => lessonsInRule(v.change)[k]).sort((a, b) => a.version - b.version)[0]?.version ?? null;
  return { fx: first('fx'), ssi: first('ssi') };
}
