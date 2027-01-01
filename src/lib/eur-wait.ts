import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';

/**
 * Sarah can tell Tend to wait for the late EUR statement in three places: the night's suggestion on the Improve tab
 * ("Wait until 07:30 for the EUR statement", which makes it a required input), the wrap-up's "Make it required", and the
 * 07:30 input rule (Lantern in a chat, Settings' suggested rule, or Add). Whichever she uses first settles the rest, so
 * the workflow page never offers again what she has just done.
 */

/** Suggestions (by `apply`) that ask Tend to wait for the EUR statement. */
const WAIT_SUGGESTIONS = ['w-ts'];

type Wf = { inputs: { name: string; required: string }[]; inputRules: { text: string; on: boolean }[] };

/** Does the workflow already wait for the EUR statement, and how. */
export function waitsForEur(w: Wf): 'required' | 'rule' | null {
  if (w.inputs.some((x) => /eur statement/i.test(x.name) && x.required === 'Required')) return 'required';
  if (w.inputRules.some((r) => r.on && /07:30/.test(r.text))) return 'rule';
  return null;
}

/** The 07:30 input rule the workflow page suggests (Settings and Lantern): Daily cash breaks, to its owner, from
 *  Wednesday (after Tuesday's late EUR statement), unless Tend already waits for it. */
export function ruleToSuggest(w: Wf & { id: string }, own: boolean, day: number): string | null {
  if (!own || w.id !== 'nda' || day < 2 || waitsForEur(w)) return null;
  return 'Wait until 07:30 for the EUR statement: on Tuesday it arrived after the run started.';
}

/** After a change that makes the workflow wait for the EUR statement, settle the open suggestion to do the same. */
export async function settleEurSuggestion(db: Db, personaId: string, workflowId: string) {
  const [w] = await db.select({ inputs: t.workflows.inputs, inputRules: t.workflows.inputRules }).from(t.workflows).where(eq(t.workflows.id, workflowId));
  const how = w && waitsForEur(w);
  if (!how) return;
  const result = how === 'rule' ? 'Already on: your 07:30 input rule waits for the EUR statement.' : 'Already on: the EUR statement is a required input, so Tend waits for it.';
  await db.update(t.proposals).set({ status: 'accepted', result })
    .where(and(eq(t.proposals.workflowId, workflowId), eq(t.proposals.personaId, personaId), eq(t.proposals.status, 'open'), inArray(t.proposals.apply, WAIT_SUGGESTIONS)));
}
