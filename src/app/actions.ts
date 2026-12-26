'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, refresh } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { demoState, proposals, workflowPrefs, twinFacts, skills } from '@/db/schema';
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

export async function confirmSkillPref(id: number) {
  const db = await getDb();
  await db.update(twinFacts).set({ status: 'ok', source: 'Confirmed by you' }).where(and(eq(twinFacts.id, id), eq(twinFacts.personaId, await getPersonaId())));
  refresh();
}

export async function forgetSkillPref(id: number) {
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
