import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { chatMessages } from '@/db/schema';

/**
 * The signal for the lesson "Use @ to run a skill on one item": a message she sent naming a workflow or skill she picked
 * herself (`picked`, set by `startChat` and `sendInChat`), in any chat. It used to be any chat with a skill and no
 * document, so opening a Home item answered by a single skill (the position file, Priya's question, or setup's "Try this
 * morning's statement" on a later day) marked the lesson done though she never typed @, and Home moved past it.
 */
export async function ranOneHerself(db: Db, personaId: string): Promise<boolean> {
  const rows = await db.select({ payload: chatMessages.payload }).from(chatMessages).where(and(eq(chatMessages.personaId, personaId), eq(chatMessages.kind, 'user')));
  return rows.some((r) => r.payload.picked === true);
}
