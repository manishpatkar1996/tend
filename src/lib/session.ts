import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { demoState, personas, twins } from '@/db/schema';

export const PERSONAS = ['sarah', 'mike', 'alex'] as const;
export type PersonaId = (typeof PERSONAS)[number];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];

export async function getPersonaId(): Promise<PersonaId> {
  const c = (await cookies()).get('tend_persona')?.value;
  return (PERSONAS as readonly string[]).includes(c ?? '') ? (c as PersonaId) : 'sarah';
}

export async function getSession() {
  const { connection } = await import('next/server');
  await connection();
  const personaId = await getPersonaId(); // reads cookies first, so this render is request-time
  const db = await getDb();
  const [state] = await db.select().from(demoState).where(eq(demoState.id, 1));
  const all = await db.select().from(personas);
  const persona = all.find((p) => p.id === personaId)!;
  const [twin] = await db.select().from(twins).where(eq(twins.personaId, personaId));
  return { db, personaId, persona, personas: all, day: state?.day ?? 0, autoRun: state?.autoRun ?? false, autoRunAsked: state?.autoRunAsked ?? false, picks: state?.picks ?? {}, toolkit: twin?.toolkit ?? [], access: twin?.access ?? {}, onboarded: twin?.onboarded ?? true };
}

/** Database for request-time rendering. Marks the caller as dynamic so Next never prerenders a DB read. */
export async function requestDb() {
  const { connection } = await import('next/server');
  await connection();
  return getDb();
}
