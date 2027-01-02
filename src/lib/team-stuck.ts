import type { Db } from '@/db/client';
import { demoState } from '@/db/schema';
import { forkedBy, stuckForkLine } from '@/lib/forked-by';

/**
 * "Where people get stuck": why Lantern opened this week across Operations, as team totals. Made-up team figures, kept in
 * one place so Alex's Home and the chat's whereStuck tool say the same thing. The last row follows the demo: nothing to
 * feature until someone forks the corporate action skill (Sarah, on Wednesday in the story; anyone from New skill), then who
 * forked it, then that it's featured once Alex features it (`stuckForkLine`).
 */
export const stuckRows = (forkLine: string): [string, number, string][] => [
  ['Late or missing statements', 14, 'A wait-until rule fixed it for 6 people'],
  ['No access to the fund ledger', 9, 'Ask IT to add the ledger connection for Operations'],
  ['Wrong skill for the work', 7, 'Summarize a document is being used for statements'],
  ['Corporate action breaks with no skill', 6, forkLine],
];

export const STUCK_ABOUT = 'Why Lantern opened this week, across Operations. Never anyone\u2019s preferences or memories.';

export type StuckRead = { about: string; reasons: { reason: string; people: number; whatHelps: string }[] };

/** The same rows for the viewer, as the chat reads them: team totals only, never a person. */
export async function teamStuckFor(db: Db, viewerId: string): Promise<StuckRead> {
  const [by, [state]] = await Promise.all([forkedBy(db), db.select({ picks: demoState.picks }).from(demoState)]);
  const rows = stuckRows(stuckForkLine(by, viewerId, state?.picks?.Operations === 'license'));
  return { about: STUCK_ABOUT, reasons: rows.map(([reason, people, whatHelps]) => ({ reason, people, whatHelps })) };
}
