'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, refresh } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { demoState, proposals } from '@/db/schema';
import { resetDemo } from '@/db/seed';
import { PERSONAS } from '@/lib/session';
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
