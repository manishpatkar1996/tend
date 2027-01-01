import { eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';

/**
 * Lantern on a workflow page, opened by hand (the button or ?): saved as a `lantern_open` with topic `workflow`, so
 * Adoption's "Opened by hand" counts it beside the chat's opens and says it was on a workflow page. It has no run:
 * it never counts as a stuck run or toward "got the run through". A workflow that isn't there saves nothing.
 */
export async function logWorkflowLanternOpen(db: Db, workflowId: string) {
  const [wf] = await db.select({ id: t.workflows.id }).from(t.workflows).where(eq(t.workflows.id, workflowId));
  if (!wf) return false;
  await db.insert(t.events).values({ type: 'lantern_open', data: { trigger: 'asked', cause: 'asked', topic: 'workflow', workflowId } });
  return true;
}
