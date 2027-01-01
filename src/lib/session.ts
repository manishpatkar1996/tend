import { cookies } from 'next/headers';
import { getDb } from '@/db/client';
import { readSessionRows, whenSeeded } from '@/lib/seeded';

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
  // Waits out a reset running in another tab (see src/lib/seeded.ts).
  const { state, all, persona: found, twin } = await readSessionRows(db, personaId);
  const persona = found!;
  return { db, personaId, persona, personas: all, day: state?.day ?? 0, autoRun: state?.autoRun ?? false, autoRunAsked: state?.autoRunAsked ?? false, picks: state?.picks ?? {}, toolkit: twin?.toolkit ?? [], access: twin?.access ?? {}, onboarded: twin?.onboarded ?? true };
}

/** Database for request-time rendering. Marks the caller as dynamic so Next never prerenders a DB read. */
export async function requestDb() {
  const { connection } = await import('next/server');
  await connection();
  const db = await getDb();
  await whenSeeded(db); // a reset in another tab may be reseeding
  return db;
}
