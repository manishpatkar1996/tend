'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, refresh } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { demoState, proposals, workflowPrefs, twinFacts, skills, twins } from '@/db/schema';
import { resetDemo } from '@/db/seed';
import { PERSONAS, getPersonaId } from '@/lib/session';
import { AUTH_COOKIE, passwordToken } from '@/lib/auth';

export async function setPersona(id: string) {
  if (!(PERSONAS as readonly string[]).includes(id)) return;
  (await cookies()).set('tend_persona', id, { path: '/', sameSite: 'lax' });
  refresh();
}

export async function resetStory() {
  await resetDemo(await getDb());
  (await cookies()).set('tend_persona', 'sarah', { path: '/', sameSite: 'lax' });
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function login(_: unknown, form: FormData) {
  const pw = process.env.DEMO_PASSWORD;
  const given = String(form.get('password') || '');
  if (!pw || given !== pw) return { error: 'That password isn\u2019t right.' };
  (await cookies()).set(AUTH_COOKIE, await passwordToken(pw), { path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 24 * 30 });
  redirect('/');
}

/** Sarah's answer to "Run Check a vendor invoice automatically?" on Home. */
export async function answerAutoRun(yes: boolean) {
  const db = await getDb();
  await db.update(demoState).set(yes ? { autoRun: true, autoRunAsked: true } : { autoRunAsked: true }).where(eq(demoState.id, 1));
  refresh();
}

/** "Not mine" on a suggested workflow. */
export async function dismissSuggestedWorkflow(id: string) {
  const db = await getDb();
  await db.update(proposals).set({ status: 'rejected', result: 'Not mine' }).where(and(eq(proposals.id, id), eq(proposals.kind, 'new_workflow')));
  refresh();
}

// Preferences on the workflow page. Always scoped to the current persona.
export async function addWorkflowPref(workflowId: string, text: string) {
  const t = text.trim().slice(0, 300);
  if (!t) return;
  const db = await getDb();
  await db.insert(workflowPrefs).values({ workflowId, personaId: await getPersonaId(), text: t, source: 'You said it', whenLabel: 'Just now' });
  refresh();
}

export async function deleteWorkflowPref(id: number) {
  const db = await getDb();
  await db.delete(workflowPrefs).where(and(eq(workflowPrefs.id, id), eq(workflowPrefs.personaId, await getPersonaId())));
  refresh();
}

export async function confirmFact(id: number) {
  const db = await getDb();
  await db.update(twinFacts).set({ status: 'ok', source: 'Confirmed by you' }).where(and(eq(twinFacts.id, id), eq(twinFacts.personaId, await getPersonaId())));
  refresh();
}

export async function forgetFact(id: number) {
  const db = await getDb();
  await db.delete(twinFacts).where(and(eq(twinFacts.id, id), eq(twinFacts.personaId, await getPersonaId())));
  refresh();
}

/** "Changes need approval" on a skill's Instructions tab. */
export async function setSkillApproval(id: string, on: boolean) {
  const db = await getDb();
  await db.update(skills).set({ approvalRequired: on }).where(eq(skills.id, id));
  refresh();
}

export async function clearRightNow() {
  const db = await getDb();
  await db.delete(twinFacts).where(and(eq(twinFacts.personaId, await getPersonaId()), eq(twinFacts.section, 'right_now')));
  refresh();
}

const ACCESS_KEYS = ['outlook', 'teams', 'sharepoint', 'coupa', 'erp', 'cal'];
/** Turn one of the twin's read-only connections on or off. */
export async function setAccess(key: string, on: boolean) {
  if (!ACCESS_KEYS.includes(key)) return;
  const db = await getDb();
  const personaId = await getPersonaId();
  const [tw] = await db.select().from(twins).where(eq(twins.personaId, personaId));
  if (!tw) return;
  await db.update(twins).set({ access: { ...tw.access, [key]: on } }).where(eq(twins.personaId, personaId));
  refresh();
}
