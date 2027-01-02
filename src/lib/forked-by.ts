import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { personas, skillVersions } from '@/db/schema';

/** Who forked Match corporate action breaks, or null before anyone has. Anyone can fork it (Sarah from the notice's chat,
 *  Mike or Alex from New skill), so screens that name the person read this, not the story's "Sarah". */
export type Forker = { id: string; first: string };

export async function forkedBy(db: Db): Promise<Forker | null> {
  const [row] = await db.select({ id: personas.id, first: personas.first }).from(skillVersions)
    .innerJoin(personas, eq(personas.id, skillVersions.createdBy))
    .where(and(eq(skillVersions.skillId, 'license'), eq(skillVersions.version, 1)));
  return row ?? null;
}

/** The person as the viewer reads them: "You" for their own fork, else their first name. */
export const forkerName = (by: Forker, viewerId: string) => (by.id === viewerId ? 'You' : by.first);

/** Alex's Home, "Where people get stuck": the corporate action row's last line. */
export function stuckForkLine(by: Forker | null, viewerId: string, featured: boolean): string {
  if (!by) return 'No skill yet. Forking Match and explain cash breaks covers most of it';
  const who = forkerName(by, viewerId);
  return featured ? `${who} forked Match corporate action breaks. Featured for Operations` : `${who} forked Match corporate action breaks: feature it`;
}

/** Sarah's work map: the Corporate action breaks insight once its skill exists. */
export const mapForkLine = (by: Forker | null, viewerId: string) =>
  !by || by.id === viewerId ? 'Uses your forked corporate action skill.' : `Uses Match corporate action breaks, forked by ${by.first}.`;
