import { and, desc, eq, gte, isNotNull } from 'drizzle-orm';
import * as t from '@/db/schema';
import type { Db } from '@/db/client';

/**
 * The line under "What's next?" on the new-chat page: the person's latest work with Tend, read from what happened.
 * Until run 93 it said "Yesterday's Halden instruction change went to Treasury." from Wednesday whenever a Halden chat
 * existed (even when nothing had gone to Treasury), and "Last time you ran Daily cash breaks on the Northbridge
 * statement." whenever a Northbridge chat existed, however long ago and whatever came after.
 */
export type LastWork =
  | { kind: 'treasury'; at: number }
  | { kind: 'run'; at: number; workflow: string; title: string | null; finished: boolean };

export const EMPTY_CHAT_DEFAULT = 'Run a workflow, use one skill, or just ask.';

export function emptyChatLine(last: LastWork | null): string {
  if (!last) return EMPTY_CHAT_DEFAULT;
  if (last.kind === 'treasury') return 'Halden\u2019s changed settlement instructions went to Treasury to verify.';
  const on = last.title ? ` on the ${last.title}` : '';
  return last.finished ? `Last time you ran ${last.workflow}${on}.` : `${last.workflow}${on} isn\u2019t finished yet.`;
}

/** The most recent of: a re-run that routed an instruction change to Treasury (an `esc` card), or a workflow run she started in a chat. */
export async function lastWorkFor(db: Db, personaId: string, workflowNames: Record<string, string>): Promise<LastWork | null> {
  const [esc] = await db.select({ at: t.chatMessages.createdAt }).from(t.chatMessages)
    .innerJoin(t.chats, eq(t.chats.id, t.chatMessages.chatId))
    .where(and(eq(t.chats.personaId, personaId), eq(t.chatMessages.kind, 'esc')))
    .orderBy(desc(t.chatMessages.id)).limit(1);
  const [run] = await db.select({ at: t.runs.startedAt, workflowId: t.runs.workflowId, status: t.runs.status, title: t.chats.title, documentId: t.chats.documentId })
    .from(t.chats).innerJoin(t.runs, eq(t.runs.id, t.chats.runId))
    .where(and(eq(t.chats.personaId, personaId), gte(t.chats.day, 0), isNotNull(t.runs.workflowId)))
    .orderBy(desc(t.runs.id)).limit(1);
  const fromRun: LastWork | null = run && workflowNames[run.workflowId!]
    ? { kind: 'run', at: run.at.getTime(), workflow: workflowNames[run.workflowId!], title: run.documentId ? run.title : null, finished: run.status === 'done' || run.status === 'failed' }
    : null;
  const fromEsc: LastWork | null = esc ? { kind: 'treasury', at: esc.at.getTime() } : null;
  if (fromEsc && fromRun) return fromRun.at > fromEsc.at ? fromRun : fromEsc;
  return fromEsc ?? fromRun;
}
