import { eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { demoState, personas, twins } from '@/db/schema';

// Reset truncates every table and then reseeds, which takes a few seconds (longer on Neon, one request per insert).
// The seed writes `demo_state` last, so its row means the story is fully loaded. A page opened in another tab
// (or prefetched) during a reset used to read half-seeded tables and fail ("persona" undefined in the shell and Home).
// Pages wait here until the seed is back instead. The wait gives up after `timeoutMs`, so a broken database
// still shows its error rather than hanging.

type Wait = { timeoutMs?: number; everyMs?: number };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The rows every page's session needs, read once the seed is complete (and read again if a reset starts between reads). */
export async function readSessionRows(db: Db, personaId: string, { timeoutMs = 20000, everyMs = 250 }: Wait = {}) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const [state] = await db.select().from(demoState).where(eq(demoState.id, 1));
    const all = await db.select().from(personas);
    const persona = all.find((p) => p.id === personaId);
    const [twin] = await db.select().from(twins).where(eq(twins.personaId, personaId));
    if ((state && persona && twin) || Date.now() >= until) return { state, all, persona, twin };
    await sleep(everyMs);
  }
}

/** Waits until the demo story is loaded (no reset half done). */
export async function whenSeeded(db: Db, { timeoutMs = 20000, everyMs = 250 }: Wait = {}) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const [state] = await db.select({ id: demoState.id }).from(demoState).where(eq(demoState.id, 1));
    if (state || Date.now() >= until) return !!state;
    await sleep(everyMs);
  }
}
