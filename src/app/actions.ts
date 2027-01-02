'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, refresh } from 'next/cache';
import { and, eq, ne } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { demoState, proposals, workflowPrefs, twinFacts, skills, twins, startedTasks, events, tasks as tasksTable } from '@/db/schema';
import { resetDemo } from '@/db/seed';
import { PERSONAS, getPersonaId } from '@/lib/session';
import { AUTH_COOKIE, passwordToken, safeNext } from '@/lib/auth';
import { wfPath, skillPath } from '@/lib/slugs';

export async function setPersona(id: string) {
  if (!(PERSONAS as readonly string[]).includes(id)) return;
  (await cookies()).set('tend_persona', id, { path: '/', sameSite: 'lax' });
  refresh();
}

export async function resetStory() {
  await resetDemo(await getDb());
  // Memories go too, so the story starts clean (failures don't block the reset).
  const { memory, safely } = await import('@/lib/ai/memory');
  await safely('reset', () => memory().reset(['sarah', 'mike', 'alex']), undefined);
  (await cookies()).set('tend_persona', 'sarah', { path: '/', sameSite: 'lax' });
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function login(_: unknown, form: FormData) {
  const pw = process.env.DEMO_PASSWORD;
  const given = String(form.get('password') || '');
  if (!pw || given !== pw) return { error: 'That password isn\u2019t right.' };
  (await cookies()).set(AUTH_COOKIE, await passwordToken(pw), { path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 24 * 30 });
  redirect(safeNext(String(form.get('next') || '')));
}

/** Sarah's answer to "Let Daily cash breaks run on its own?" on Home. */
export async function answerAutoRun(yes: boolean) {
  await setOnItsOwn(yes);
}

/** On its own for Daily cash breaks, from Home's ask or the workflow's Settings. Only its owner changes it; it can be turned
 *  on once it has earned it and taken back at any time. Either way she has decided, so Home stops asking. */
export async function setOnItsOwn(on: boolean) {
  const o = await ownWorkflow('nda');
  if (!o) return;
  const [state] = await o.db.select({ day: demoState.day }).from(demoState).where(eq(demoState.id, 1));
  const { onItsOwnOffered } = await import('@/lib/autonomy');
  if (on && !onItsOwnOffered(state?.day ?? 0)) return;
  await o.db.update(demoState).set({ autoRun: on, autoRunAsked: true }).where(eq(demoState.id, 1));
  refresh();
}

/** Alex's Core AI picks on Adoption: the skill featured on Home for a team ('' features nothing). */
export async function setTeamPick(team: string, skillId: string) {
  if (!['Operations', 'Legal', 'Compliance'].includes(team)) return;
  const db = await getDb();
  if (skillId) {
    const [sk] = await db.select({ id: skills.id }).from(skills).where(eq(skills.id, skillId));
    if (!sk) return;
  }
  const [state] = await db.select({ picks: demoState.picks }).from(demoState).where(eq(demoState.id, 1));
  await db.update(demoState).set({ picks: { ...(state?.picks ?? {}), [team]: skillId } }).where(eq(demoState.id, 1));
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

/** Undo a skill change from the skill page. */
export async function undoSkillVersion(skillId: string, version: number) {
  const { undoVersion } = await import('@/lib/skills/update');
  await undoVersion(await getDb(), skillId, version);
  refresh();
}

/** Change a skill by describing it: Haiku writes the rule, the saved answers are replayed, then it applies or is held. */
export async function changeSkill(skillId: string, text: string) {
  const { draftRule, updateSkill } = await import('@/lib/skills/update');
  const db = await getDb();
  const personaId = await getPersonaId();
  const [k] = await db.select().from(skills).where(eq(skills.id, skillId));
  const [state] = await db.select().from(demoState).where(eq(demoState.id, 1));
  if (!k || !text.trim()) return null;
  const rule = await draftRule({ skillName: k.name, correction: text, suggested: text.trim().replace(/\.?$/, '.') });
  const r = await updateSkill(db, { skillId, rule, source: `Changed with Tend by ${personaId.charAt(0).toUpperCase() + personaId.slice(1)}`, personaId, whenLabel: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'][state?.day ?? 0] });
  refresh();
  return { rule, version: r.version, applied: r.applied, pass: r.replay.pass, total: r.replay.total, pinnedFail: r.replay.pinnedFail };
}

/** Run the overnight job for the current demo day and move to the next morning. Returns the steps for the overlay. */
export async function runOvernight() {
  const { runNight } = await import('@/lib/night');
  const db = await getDb();
  const r = await runNight(db);
  revalidatePath('/', 'layout');
  return { steps: r.steps, day: r.day, next: r.next };
}

export async function acceptSuggestion(id: string) {
  const { acceptProposal } = await import('@/lib/night/proposals');
  const r = await acceptProposal(await getDb(), await getPersonaId(), id);
  refresh();
  return r;
}

export async function rejectSuggestion(id: string) {
  const { rejectProposal } = await import('@/lib/night/proposals');
  await rejectProposal(await getDb(), await getPersonaId(), id);
  refresh();
}

export async function answerQuestion(id: string, answer: string) {
  const { answerAsk } = await import('@/lib/night/proposals');
  await answerAsk(await getDb(), await getPersonaId(), id, answer);
  refresh();
}

export async function undoSuggestion(id: string) {
  const { undoProposal } = await import('@/lib/night/proposals');
  await undoProposal(await getDb(), await getPersonaId(), id);
  refresh();
}

/** Replace a workflow's steps with the edited list (in order). Only the owner's workflows change, as with its settings. */
export async function saveWorkflowSteps(workflowId: string, steps: { name: string; kind: string; skillId: string | null; description: string; whenText: string; produces: string; gate: boolean }[]) {
  const o = await ownWorkflow(workflowId);
  if (!o) return;
  const { db } = o;
  const { workflowSteps: ws } = await import('@/db/schema');
  const clean = steps.filter((s) => s.name.trim()).map((s, position) => ({ workflowId, position, name: s.name.trim().slice(0, 120), kind: ['tend', 'skill', 'you', 'gap'].includes(s.kind) ? s.kind : 'you', skillId: s.kind === 'skill' ? s.skillId : null, description: s.description || null, whenText: s.whenText || null, produces: s.produces || null, gate: s.kind === 'you' ? true : !!s.gate }));
  await db.delete(ws).where(eq(ws.workflowId, workflowId));
  if (clean.length) await db.insert(ws).values(clean);
  revalidatePath('/workflows/[id]', 'page');
}

/** Create a workflow from the form (blank or from a suggested workflow) and open it. */
export async function createWorkflow(o: { suggestionId: string | null; name: string; description: string; steps: { name: string; kind: string; skillId: string | null; description: string; whenText: string; produces: string; gate: boolean }[]; sources: string[]; inputs: { name: string; format: string; from: string; required: string }[] }) {
  const db = await getDb();
  const personaId = await getPersonaId();
  const { workflows: wfs } = await import('@/db/schema');
  const id = 'cw-' + crypto.randomUUID().slice(0, 8);
  await db.insert(wfs).values({ id, ownerId: personaId, name: o.name.slice(0, 80), description: o.description || 'Added by you', perWeek: 0, perLabel: 'Added by you', isNew: true, sources: o.sources.map((app) => ({ app, where: '', what: 'New work like this' })), inputs: o.inputs, rules: ['Never sends, approves or pays: you do'], output: 'The result, checked by you', createdFrom: o.suggestionId });
  await saveWorkflowSteps(id, o.steps);
  if (o.suggestionId) await db.update(proposals).set({ status: 'accepted', result: 'Set up as a workflow.' }).where(eq(proposals.id, o.suggestionId));
  const [tw] = await db.select().from(twins).where(eq(twins.personaId, personaId));
  const add = o.steps.map((s) => s.skillId).filter((x): x is string => !!x && !tw.toolkit.includes(x));
  if (add.length) await db.update(twins).set({ toolkit: [...tw.toolkit, ...add] }).where(eq(twins.personaId, personaId));
  revalidatePath('/workflows');
  redirect(wfPath(id));
}

const DAY_LABEL = async () => ['Monday', 'Tuesday', 'Wednesday', 'Thursday'][(await (await getDb()).select().from(demoState).where(eq(demoState.id, 1)))[0]?.day ?? 0];

export async function forkCreditNoteSkill() {
  const { ensureCreditNoteSkill } = await import('@/lib/chat/service');
  const db = await getDb();
  const [state] = await db.select().from(demoState).where(eq(demoState.id, 1));
  await ensureCreditNoteSkill(db, await getPersonaId(), state?.day ?? 0);
  redirect(skillPath('license'));
}

export async function createSkillFromDescription(name: string, what: string) {
  const { draftSkillBody, saveNewSkill } = await import('@/lib/skills/create');
  const personaId = await getPersonaId();
  const body = await draftSkillBody(name.trim(), what.trim());
  const id = await saveNewSkill(await getDb(), personaId, { name: name.trim(), body, source: `Described by ${personaId.charAt(0).toUpperCase() + personaId.slice(1)}, drafted by Tend`, whenLabel: await DAY_LABEL() });
  redirect(skillPath(id));
}

export async function createSkillFromFile(body: string) {
  const { saveNewSkill } = await import('@/lib/skills/create');
  const matter = (await import('gray-matter')).default;
  const fm = matter(body).data as { name?: string };
  const name = (fm.name ?? 'New skill').replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  const id = await saveNewSkill(await getDb(), await getPersonaId(), { name, body, source: 'Uploaded SKILL.md', whenLabel: await DAY_LABEL() });
  redirect(skillPath(id));
}

/** Finish onboarding: drop workflows that aren't theirs, add the new work they named, mark the twin as set up. */
export async function finishOnboarding(o: { notMine: string[]; added: string[]; then?: 'home' | 'try' }) {
  const db = await getDb();
  const personaId = await getPersonaId();
  const { saveSetup } = await import('@/lib/setup');
  await saveSetup(db, personaId, o);
  revalidatePath('/', 'layout');
  if (o.then === 'try') {
    const { openTask } = await import('@/lib/chat/service');
    const { statementToTry } = await import('@/lib/queries');
    const st = (await db.select().from(demoState).where(eq(demoState.id, 1)))[0];
    const day = st?.day ?? 0;
    // Today's statement, whichever day it is; one already open goes back to its chat rather than starting a second run.
    // Not for work she just said isn't hers (the screen hides the button then too).
    const pick = await statementToTry(db, personaId, day, st?.autoRun ?? false);
    const chatId = pick && !o.notMine.includes(pick.workflowId) ? pick.chatId ?? await openTask(db, personaId, day, pick.taskId) : null;
    if (chatId) redirect(`/chat/${chatId}`);
  }
  redirect('/');
}

/** Delete one memory from the person's twin (Mem0). */
export async function forgetMemory(id: string) {
  const { memory } = await import('@/lib/ai/memory');
  const personaId = await getPersonaId();
  if ((await memory().list(personaId)).some((m) => m.id === id)) await memory().remove(id); // only this person's memories
  refresh();
}

/** Upload a PDF to check or ask about. Returns the new document for the composer, or a message to show. */
export async function uploadDocument(form: FormData): Promise<{ doc: import('@/lib/documents/upload').UploadedDoc } | { error: string }> {
  const { saveUpload, UploadError } = await import('@/lib/documents/upload');
  const file = form.get('file');
  if (!(file instanceof File)) return { error: 'Choose a PDF to upload.' };
  const personaId = await getPersonaId();
  try {
    return { doc: await saveUpload(await getDb(), personaId, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }) };
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message };
    console.error('upload failed', e);
    return { error: 'The upload didn\u2019t work. Try again in a moment.' };
  }
}

/** Workflow settings (v2): input rules and Prepare ahead. Only the owner's workflows change. */
async function ownWorkflow(id: string) {
  const db = await getDb();
  const { workflows } = await import('@/db/schema');
  const [w] = await db.select().from(workflows).where(eq(workflows.id, id));
  if (!w || (w.ownerId && w.ownerId !== (await getPersonaId()))) return null;
  return { db, w, workflows };
}

export async function setInputRule(workflowId: string, index: number, on: boolean) {
  const o = await ownWorkflow(workflowId);
  if (!o || !o.w.inputRules[index]) return;
  await o.db.update(o.workflows).set({ inputRules: o.w.inputRules.map((r, i) => (i === index ? { ...r, on } : r)) }).where(eq(o.workflows.id, workflowId));
  if (on) await (await import('@/lib/eur-wait')).settleEurSuggestion(o.db, await getPersonaId(), workflowId);
  refresh();
}

export async function addInputRule(workflowId: string, text: string) {
  const t = text.trim().slice(0, 200);
  const o = await ownWorkflow(workflowId);
  if (!o || !t) return;
  await o.db.update(o.workflows).set({ inputRules: [...o.w.inputRules, { text: t, on: true, source: 'Added by you' }] }).where(eq(o.workflows.id, workflowId));
  // A 07:30 rule does what the night's "Wait until 07:30 for the EUR statement" asks: settle it, as Prepare ahead does its own.
  await (await import('@/lib/eur-wait')).settleEurSuggestion(o.db, await getPersonaId(), workflowId);
  refresh();
}

export async function setPrepareAhead(workflowId: string, on: boolean) {
  const o = await ownWorkflow(workflowId);
  if (!o) return;
  const { setPrepareAheadFor } = await import('@/lib/night/proposals');
  await setPrepareAheadFor(o.db, await getPersonaId(), workflowId, on);
  refresh();
}

/** Draft a workflow from a pasted procedure document (SOP). Nothing is saved until the person creates it. */
export async function draftWorkflowFromSop(text: string) {
  const { draftFromSop } = await import('@/lib/skills/sop');
  return draftFromSop(text);
}


/** Today on Home: put an item off until later today, say it isn't yours, or undo either. Tend never deletes the item. */
export async function setTaskState(taskId: string, state: 'later' | 'not_mine' | null) {
  const db = await getDb();
  const personaId = await getPersonaId();
  const [task] = await db.select({ title: tasksTable.title, workflowId: tasksTable.workflowId }).from(tasksTable).where(and(eq(tasksTable.id, taskId), eq(tasksTable.personaId, personaId)));
  if (!task) return;
  await db.delete(startedTasks).where(and(eq(startedTasks.taskId, taskId), eq(startedTasks.personaId, personaId), ne(startedTasks.state, 'started')));
  if (state) await db.insert(startedTasks).values({ taskId, personaId, state });
  await db.insert(events).values({ type: 'task_set_aside', data: { taskId, personaId, state, title: task.title, workflowId: task.workflowId } });
  refresh();
}

/** The workflow page's Lantern was opened by hand: counted on Adoption's Lantern tab. Nothing on screen changes. */
export async function workflowLanternOpened(workflowId: string) {
  const { logWorkflowLanternOpen } = await import('@/lib/lantern-log');
  await logWorkflowLanternOpen(await getDb(), String(workflowId));
}
