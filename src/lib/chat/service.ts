// Chat: what happens when a person opens a task, sends a message, or acts on a card in a chat.
// Messages are rows in chat_messages ({ kind, payload }). Workflow runs go through the runner, so every step is
// saved and traced; the chat only shows where the run is and what the person decided.
import { and, asc, desc, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { advanceUntilStopped, resume, startRun, type Finding, type FindingStatus, type RunState } from '@/lib/runner';
import { runnerDeps } from '@/lib/skills/executor';
import { CANNED, DRAFT_SKILLS, LICENSE_BODY } from '@/lib/skills/fixtures';
import { draftRule, undoVersion, updateSkill } from '@/lib/skills/update';
import { memory, safely } from '@/lib/ai/memory';
import { wfPath, skillPath } from '@/lib/slugs';
import { unfinishedRuns } from '@/lib/queries';
import { draftShown } from './draft-shown';
import { settleEurSuggestion } from '@/lib/eur-wait';
import { ON_ITS_OWN_BAR, ON_ITS_OWN_NOT_YET, onItsOwnOffered } from '@/lib/autonomy';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];

export const vs = (n: number) => `v1.${n}`;
export type ChatInput = { text?: string; documentId?: string | null; skillId?: string | null; workflowId?: string | null };
export type WrapItem = { k: 'gap' | 'context' | 'tonight' | 'keeper'; state: 'ask' | 'done'; t: string; d?: string; res?: string; rule?: string; notOwner?: boolean };
export type ReviewPayload = { runId: number; docId: string; skillId?: string; version: number; findings: Finding[]; edits: Record<string, FindingStatus>; flags: Record<string, string>; accepted: boolean; pinned: boolean; rerun?: boolean; tokens?: number; cost?: number };

const ENTITY = 'Fund A';
const newId = () => 'c' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);

async function add(db: Db, chatId: string, personaId: string, kind: string, payload: Record<string, unknown> = {}) {
  const [m] = await db.insert(t.chatMessages).values({ chatId, personaId, kind, payload }).returning();
  return m;
}
async function msgById(db: Db, chatId: string, id: number) {
  const [m] = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.id, id)));
  if (!m) throw new Error('Message not found');
  return m;
}
const setPayload = (db: Db, id: number, payload: Record<string, unknown>) => db.update(t.chatMessages).set({ payload }).where(eq(t.chatMessages.id, id));
export async function chatExists(db: Db, personaId: string, chatId: string) {
  return (await db.select({ id: t.chats.id }).from(t.chats).where(and(eq(t.chats.id, chatId), eq(t.chats.personaId, personaId)))).length > 0;
}
export async function taskToday(db: Db, personaId: string, day: number, taskId: string) {
  return (await db.select({ id: t.tasks.id }).from(t.tasks).where(and(eq(t.tasks.id, taskId), eq(t.tasks.personaId, personaId), eq(t.tasks.day, day)))).length > 0;
}
async function getChat(db: Db, chatId: string, personaId: string) {
  const [c] = await db.select().from(t.chats).where(and(eq(t.chats.id, chatId), eq(t.chats.personaId, personaId)));
  if (!c) throw new Error('Chat not found');
  return c;
}
async function skillLabel(db: Db, id: string) {
  const [s] = await db.select().from(t.skills).where(eq(t.skills.id, id));
  return s ? `${s.name} ${vs(s.liveVersion)}` : id;
}
async function doc(db: Db, id: string) {
  const [d] = await db.select().from(t.documents).where(eq(t.documents.id, id));
  if (!d) throw new Error(`Document ${id} not found`);
  return d;
}
const docTitle = (d: { who: string; kind: string }) => d.who + (d.kind === 'corporate_action' ? ' corporate action' : ' statement');

async function createChat(db: Db, personaId: string, day: number, o: { title: string; workflowId?: string | null; skillId?: string | null; documentId?: string | null }) {
  const id = newId();
  await db.insert(t.chats).values({ id, personaId, title: o.title.slice(0, 60), workflowId: o.workflowId ?? null, skillId: o.skillId ?? null, documentId: o.documentId ?? null, day });
  return id;
}

/** Check a document: read it, gather the inputs (via the runner), then ask the two questions. */
async function beginDocument(db: Db, personaId: string, day: number, chatId: string, documentId: string, taskId?: string) {
  const d = await doc(db, documentId);
  // Once the corporate action skill is forked, a notice goes straight to it: the wrong-skill card would say there's no skill.
  if (d.kind === 'corporate_action' && (await db.select({ id: t.skills.id }).from(t.skills).where(eq(t.skills.id, 'license'))).length) {
    const c = await getChat(db, chatId, personaId);
    if (c.runId && c.workflowId === 'lic') return void (await add(db, chatId, personaId, 'assistant', { text: 'This chat has matched the notice already: its review is above.' }));
    await db.update(t.chats).set({ title: docTitle(d), documentId }).where(eq(t.chats.id, chatId));
    return checkCreditNote(db, personaId, day, chatId, `Reading ${d.fileName}`);
  }
  await add(db, chatId, personaId, 'steps', { items: [`Reading ${d.fileName}`, `Using ${await skillLabel(db, 'nda')}`] });
  if (d.kind === 'corporate_action') {
    await db.update(t.chats).set({ title: docTitle(d), documentId, skillId: 'nda', workflowId: null }).where(eq(t.chats.id, chatId));
    await add(db, chatId, personaId, 'wrongskill', { done: false });
    return;
  }
  const run = await startRun(db, { workflowId: 'nda', personaId, title: docTitle(d), documentId, taskId, day });
  await db.update(t.chats).set({ title: docTitle(d), documentId, workflowId: 'nda', skillId: 'nda', runId: run.id }).where(eq(t.chats.id, chatId));
  await advanceUntilStopped(db, run.id, runnerDeps(), 1); // gather only
  const [r] = await db.select().from(t.runs).where(eq(t.runs.id, run.id));
  const st = r.state as RunState;
  const [twin] = await db.select().from(t.twins).where(eq(t.twins.personaId, personaId));
  const coupa = !!twin?.access?.coupa;
  const po = (d.po ?? '').split(',')[0];
  const has = (name: string) => !!st.inputs?.[name];
  // An uploaded statement's account may not be in the ledger, and its counterparty may be new.
  const uploaded = !!d.personaId;
  const poFound = !uploaded || (!!po && (await db.select().from(t.purchaseOrders).where(eq(t.purchaseOrders.id, po))).length > 0);
  const vendorFound = !uploaded || (await db.select().from(t.vendors)).some((v) => d.who.toLowerCase().startsWith(v.name.toLowerCase().split(' ')[0]));
  const rows: [string, string, boolean, string][] = [
    ['The statement', 'PDF', has('The statement'), d.fileName],
    ['Cash ledger', 'Ledger record', has('Cash ledger') && poFound, !coupa ? 'The fund ledger isn\u2019t connected, so I\u2019ll ask you' : poFound ? `Found ${po} in the ledger` : po ? `${po} isn\u2019t in the ledger, so I\u2019ll ask you` : 'No account named on the statement, so I\u2019ll ask you'],
    ['EUR statement', 'PDF', has('EUR statement'), uploaded ? 'Only needed if the statement has EUR lines' : has('EUR statement') ? 'Arrived at 07:10' : 'Not in yet: it usually comes by 07:30'],
    ['Settlement instruction list', 'SSI record', has('Settlement instruction list') && vendorFound, vendorFound ? 'Found, instructions on file' : `${d.who} isn\u2019t on the list: treat it as a new counterparty`],
  ];
  const note = st.missingOptional?.length ? 'The EUR statement is optional for this workflow, so I\u2019ll carry on and mark the EUR lines I can\u2019t match. You can make it required in the workflow\u2019s inputs.' : 'Everything required is here.';
  await add(db, chatId, personaId, 'inputs', { rows, note });
  const facts = await db.select().from(t.twinFacts).where(eq(t.twinFacts.personaId, personaId));
  await add(db, chatId, personaId, 'form', { docId: documentId, known: facts.some((f) => /statements are for/i.test(f.text)), entity: ENTITY, po: d.po, vendorKind: d.vendorKind, coupa: coupa && poFound, done: false });
}

/** A single skill's answer, with Accept and Not right. Opened from Home, it carries the task, so Today keeps the item until she answers it. */
async function canned(db: Db, personaId: string, chatId: string, key: string, taskId?: string) {
  const c = CANNED[key] ?? CANNED[key.replace(/^nda$/, 'ndaClean')];
  // No sample for this skill: say so under its own name, rather than show another skill's answer as if it ran.
  if (!c) return void (await add(db, chatId, personaId, 'assistant', { text: `Nothing ran: this demo has no sample answer for ${await skillLabel(db, key)}. The Northbridge and Halden statements and the corporate action run end to end, and you can ask me about this skill.` }));
  await add(db, chatId, personaId, 'steps', { items: [`Using ${await skillLabel(db, c.skill)}`] });
  await add(db, chatId, personaId, 'canned', { key: CANNED[key] ? key : 'ndaClean', skillId: c.skill, ok: false, ...(taskId ? { taskId } : {}) });
}

/** Run workflow (its page, Lantern's Ask, @): say what Tend can do with it now. A step with no skill stops a run, so say so
 *  rather than show another skill's answer; the corporate action needs its notice. */
async function startWorkflow(db: Db, personaId: string, chatId: string, workflowId: string) {
  const steps = await db.select().from(t.workflowSteps).where(eq(t.workflowSteps.workflowId, workflowId)).orderBy(asc(t.workflowSteps.position));
  const skills = new Set((await db.select({ id: t.skills.id }).from(t.skills)).map((s) => s.id));
  const gapAt = steps.findIndex((s) => s.kind === 'gap' || (s.kind === 'skill' && !(s.skillId && skills.has(s.skillId))));
  const firstAt = steps.findIndex((s) => s.kind === 'skill' && !!s.skillId && skills.has(s.skillId));
  const say = async (text: string) => void (await add(db, chatId, personaId, 'assistant', { text }));
  const gap = gapAt >= 0 ? `Step ${gapAt + 1}, ${steps[gapAt].name}, has no skill yet, so a run would stop there.` : '';
  if (workflowId === 'lic') return say(gap ? `${gap} Attach the notice with + and I\u2019ll show which cash checks still apply; you can fork a skill from them.` : `Attach the notice with + and I\u2019ll match it with ${await skillLabel(db, steps[firstAt].skillId!)}.`);
  if (gap && (firstAt < 0 || gapAt < firstAt)) return say(`${gap} Open the workflow and create a skill for that step first.`);
  if (firstAt < 0) return say('This workflow has no skills yet. Tell me what you\u2019re working on and I\u2019ll suggest the steps.');
  return canned(db, personaId, chatId, steps[firstAt].skillId!);
}

async function respond(db: Db, personaId: string, day: number, chatId: string, i: ChatInput) {
  if (i.documentId) return beginDocument(db, personaId, day, chatId, i.documentId);
  if (i.workflowId) {
    if (i.workflowId === 'nda') return void (await add(db, chatId, personaId, 'wfstart', { workflowId: 'nda' }));
    return startWorkflow(db, personaId, chatId, i.workflowId);
  }
  if (i.skillId === 'nda') return void (await add(db, chatId, personaId, 'assistant', { text: 'Attach the statement with + and I\u2019ll match it against the cash ledger.' }));
  if (i.skillId) return canned(db, personaId, chatId, i.skillId);
  const text = i.text ?? '';
  if (/^how do i use (you|this|tend)/i.test(text)) return void (await add(db, chatId, personaId, 'how', {}));
  // Anything else is a question for the model (lib/chat/reply.ts); the client asks for the reply after the message shows.
}

/** True when a message is free text that the model should answer. A typed ask for the custodian query is answered too,
 *  unless the chat's run has the query ready to show (`draftReady`). */
export function needsModelReply(i: ChatInput) {
  const text = i.text ?? '';
  return !i.documentId && !i.workflowId && !i.skillId && !!text.trim() && !/^how do i use (you|this|tend)/i.test(text);
}

/** A typed ask for the custodian query ("Draft the custodian query", "write the email"). */
export const DRAFT_ASK = /email the vendor|custodian query|^(?:(?:can|could|would) you |please )?(draft|write|show)\b.*\b(email|reply|query)/i;

/** The chat's run has drafted its custodian query and waits for her OK, and the draft isn't shown yet: a typed ask shows
 *  it, as the button under the review does. Anything else (before the match, before Accept, nothing open, already shown,
 *  no run at all) goes to the chat model, so the ask is answered instead of left with nothing under it. */
export async function draftReady(db: Db, chatId: string) {
  const [c] = await db.select({ runId: t.chats.runId }).from(t.chats).where(eq(t.chats.id, chatId));
  if (!c?.runId) return false;
  if (draftShown(await db.select({ kind: t.chatMessages.kind }).from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId)).orderBy(asc(t.chatMessages.id)))) return false;
  const [run] = await db.select().from(t.runs).where(eq(t.runs.id, c.runId));
  const st = (run?.state ?? {}) as RunState;
  return run?.status === 'waiting' && st.waitingFor?.kind === 'ok' && !!st.draft;
}

/** A how-to question about Tend that Lantern can answer (then the chat model doesn't also answer it). */
const lanternTakes = (i: ChatInput, wf: string) => !!(i.text && !i.documentId && HOW_TO.test(i.text.trim()) && howTo(i.text.trim(), wf));

const defaultText = (i: ChatInput, kind?: string) => i.text?.trim() || (i.documentId ? (kind === 'corporate_action' ? 'Can you match this corporate action?' : 'Match this statement') : '');

/** She picked the workflow or skill herself (@ in the composer, a run card, a chip), as opposed to opening a Home item or
 *  pressing a card's next step, which also name a skill. The lesson "Use @ to run a skill on one item" reads this mark
 *  (`ranOneHerself` in src/lib/lesson-signals.ts). */
const picked = (i: ChatInput) => (i.skillId || i.workflowId ? { picked: true } : {});

/** A new chat from the composer (Home or New chat). Returns the chat id. */
export async function startChat(db: Db, personaId: string, day: number, i: ChatInput) {
  const d = i.documentId ? await doc(db, i.documentId) : null;
  const wfName = i.workflowId ? (await db.select().from(t.workflows).where(eq(t.workflows.id, i.workflowId)))[0]?.name : null;
  const skName = i.skillId ? (await db.select().from(t.skills).where(eq(t.skills.id, i.skillId)))[0]?.name : null;
  const title = d ? docTitle(d) : wfName ?? skName ?? (i.text?.trim() || 'New chat');
  const id = await createChat(db, personaId, day, { title, workflowId: i.workflowId, skillId: i.skillId, documentId: i.documentId });
  const how = lanternTakes(i, i.workflowId ?? 'nda');
  await add(db, id, personaId, 'user', { text: defaultText(i, d?.kind), documentId: i.documentId ?? null, skillId: i.documentId ? null : i.skillId ?? null, workflowId: i.workflowId ?? null, ...picked(i), ...(needsModelReply(i) && !how ? { awaitingReply: true } : {}) });
  await respond(db, personaId, day, id, i);
  if (how) await askLantern(db, personaId, id, i.text!.trim());
  return id;
}

/** A message in an existing chat. */
export async function sendInChat(db: Db, personaId: string, day: number, chatId: string, i: ChatInput) {
  await getChat(db, chatId, personaId);
  const d = i.documentId ? await doc(db, i.documentId) : null;
  const how = lanternTakes(i, await chatWorkflow(db, chatId));
  const draft = !how && !i.documentId && !!i.text && DRAFT_ASK.test(i.text) && (await draftReady(db, chatId));
  await add(db, chatId, personaId, 'user', { text: defaultText(i, d?.kind), documentId: i.documentId ?? null, skillId: i.documentId ? null : i.skillId ?? null, workflowId: i.workflowId ?? null, ...picked(i), ...(needsModelReply(i) && !how && !draft ? { awaitingReply: true } : {}) });
  if (draft) return emailVendor(db, personaId, chatId);
  await respond(db, personaId, day, chatId, i);
  if (how) await askLantern(db, personaId, chatId, i.text!.trim());
  else if (needsModelReply(i)) await closeHowTo(db, chatId);
}

/** A question for the model closes an open how-to answer, so the old answer doesn't sit beside the new reply.
 *  Lantern for a stuck run stays: it's about the run, not the last question. */
async function closeHowTo(db: Db, chatId: string) {
  const open = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'lantern')));
  for (const m of open) {
    const p = m.payload as { trigger?: string; dismissed?: boolean };
    if (p.trigger === 'how_to' && !p.dismissed) await setPayload(db, m.id, { ...m.payload, dismissed: true });
  }
}

/** Open a task from Home. Returns the chat to show, or null when the task isn't part of the sample story. */
export async function openTask(db: Db, personaId: string, day: number, taskId: string): Promise<string | null> {
  const [task] = await db.select().from(t.tasks).where(and(eq(t.tasks.id, taskId), eq(t.tasks.personaId, personaId), eq(t.tasks.day, day)));
  if (!task) return null;
  if (task.chat) {
    const [c] = await db.select().from(t.chats).where(and(eq(t.chats.personaId, personaId), eq(t.chats.documentId, task.chat)));
    if (c) return c.id;
  }
  if (!task.documentId && !task.skillId) return null;
  // Opened before and not finished (a second click, or the lesson's button): go back to that chat rather than start a second run.
  const open = (await unfinishedRuns(db, personaId, [taskId])).get(taskId);
  if (open) return open.chatId;
  await db.insert(t.startedTasks).values({ taskId, personaId }).onConflictDoUpdate({ target: [t.startedTasks.taskId, t.startedTasks.personaId], set: { state: 'started' } });
  if (task.documentId) {
    const d = await doc(db, task.documentId);
    const id = await createChat(db, personaId, day, { title: docTitle(d), documentId: d.id, workflowId: d.kind === 'statement' ? 'nda' : null, skillId: 'nda' });
    await add(db, id, personaId, 'user', { text: defaultText({ documentId: d.id }, d.kind), documentId: d.id });
    await beginDocument(db, personaId, day, id, d.id, taskId);
    return id;
  }
  const id = await createChat(db, personaId, day, { title: task.title.replace(/[\u201c\u201d]/g, ''), skillId: task.skillId });
  await add(db, id, personaId, 'user', { text: task.title, skillId: task.skillId });
  await canned(db, personaId, id, task.canned || task.skillId!, taskId);
  return id;
}

/** Run a workflow on the statement picked from the custodian inbox. */
export async function pickInvoice(db: Db, personaId: string, day: number, chatId: string, msgId: number, documentId: string) {
  const m = await msgById(db, chatId, msgId);
  await setPayload(db, m.id, { ...m.payload, picked: documentId });
  await add(db, chatId, personaId, 'user', { text: 'Run it on this one', documentId });
  const taskId = documentId === 'larkspur' ? 'in-lark' : documentId === 'corvane' ? 'in-corv' : null;
  if (taskId) await db.insert(t.startedTasks).values({ taskId, personaId }).onConflictDoUpdate({ target: [t.startedTasks.taskId, t.startedTasks.personaId], set: { state: 'started' } });
  await beginDocument(db, personaId, day, chatId, documentId, taskId ?? undefined);
}

/** The two questions answered: remember the fund, give the ledger account if the ledger isn't connected, run the match. */
export async function submitForm(db: Db, personaId: string, chatId: string, msgId: number) {
  const c = await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  if ((m.payload as { done?: boolean }).done || !c.runId) return;
  await setPayload(db, m.id, { ...m.payload, done: true });
  const d = await doc(db, c.documentId!);
  const facts = await db.select().from(t.twinFacts).where(eq(t.twinFacts.personaId, personaId));
  if (!facts.some((f) => /statements are for/i.test(f.text))) await db.insert(t.twinFacts).values({ personaId, section: 'work', text: `Morning statements are for ${ENTITY}`, source: 'From your answer in a chat', when: 'Today' });
  if (!facts.some((f) => f.text.includes(d.who))) await db.insert(t.twinFacts).values({ personaId, section: 'right_now', text: `Working on the ${d.who} statement`, source: 'From your chats', when: 'Today', expiresLabel: 'Clears after 30 days' });
  await add(db, chatId, personaId, 'steps', { items: ['Matching 12 lines against the cash ledger and settlement instructions', 'Checking every quote against the statement'] });
  const [run] = await db.select().from(t.runs).where(eq(t.runs.id, c.runId));
  // The form answers the ledger account question; it doesn't supply any other missing document.
  if (run.status === 'needs_input') await resume(db, run.id, { inputs: Object.fromEntries(((run.state as RunState).missingRequired ?? []).filter((n) => /ledger/i.test(n)).map((n) => [n, true])) });
  await advanceUntilStopped(db, run.id, runnerDeps());
  await refreshFormLantern(db, chatId, run.id);
  const [after] = await db.select().from(t.runs).where(eq(t.runs.id, run.id));
  const st = after.state as RunState;
  if (after.status === 'needs_input' && st.needs?.kind === 'inputs') await openLantern(db, personaId, chatId, run.id, 'stopped_input', d.who);
  const held = after.status === 'needs_input' && st.needs?.kind === 'inputs' && st.needs.rule ? await ruleOwner(db, after.workflowId ?? 'nda', personaId) : null;
  if (after.status === 'needs_input' && st.needs?.kind === 'inputs') return void (await add(db, chatId, personaId, 'assistant', { text: st.needs.rule ? (held?.own === false ? `Waiting, as ${held.first}\u2019s input rule on ${held.wfName} asks. ${st.needs.why ?? ''} Run it again when it arrives. The rule is ${held.first}\u2019s to change.` : `Waiting, as your input rule asks. ${st.needs.why ?? ''} Run it again when it arrives, or turn the rule off in the workflow\u2019s settings.`) : `Daily cash breaks needs the ${st.needs.missing.join(' and ')} before it matches this statement. Ask the custodian for it, or change the workflow\u2019s inputs if it shouldn\u2019t be required.` }));
  if (after.status === 'failed' || !st.findings) return void (await add(db, chatId, personaId, 'assistant', { text: `The check didn\u2019t finish${await failReason(db, run.id)}. Try again in a moment.` }));
  const steps = await db.select().from(t.runSteps).where(eq(t.runSteps.runId, run.id));
  const tokens = steps.reduce((n, x) => n + (x.tokensIn ?? 0) + (x.tokensOut ?? 0), 0);
  const cost = steps.reduce((n, x) => n + (x.cost ?? 0), 0);
  const review: ReviewPayload = { runId: run.id, docId: d.id, version: st.findingsBy?.version ?? 1, findings: st.findings, edits: {}, flags: {}, accepted: false, pinned: false, tokens, cost };
  await add(db, chatId, personaId, 'review', review);
  if (d.couldnt.length) await openLantern(db, personaId, chatId, run.id, 'missing_input', d.who);
}

/** Why a run step failed, for the message in chat (the demo shows it so problems are easy to report). */
async function failReason(db: Db, runId: number) {
  const steps = await db.select().from(t.runSteps).where(and(eq(t.runSteps.runId, runId), eq(t.runSteps.status, 'failed')));
  const err = (steps.pop()?.output as { error?: string } | null)?.error;
  return err ? `: ${err.slice(0, 240)}` : '';
}

async function review(db: Db, chatId: string, msgId: number) {
  const m = await msgById(db, chatId, msgId);
  return { m, p: m.payload as unknown as ReviewPayload };
}

export async function setFindingStatus(db: Db, personaId: string, chatId: string, msgId: number, check: string, status: FindingStatus) {
  await getChat(db, chatId, personaId);
  const { m, p } = await review(db, chatId, msgId);
  if (p.accepted) return;
  const f = p.findings.find((x) => x.check === check);
  if (!f) return;
  const edits = { ...p.edits };
  if (f.status === status) delete edits[check]; else edits[check] = status;
  await setPayload(db, m.id, { ...p, edits });
}

export async function flagFinding(db: Db, personaId: string, chatId: string, msgId: number, check: string, reason: string) {
  await getChat(db, chatId, personaId);
  const { m, p } = await review(db, chatId, msgId);
  if (p.accepted) return;
  await setPayload(db, m.id, { ...p, flags: { ...p.flags, [check]: reason } });
  // A missed issue pauses auto-run until the skill earns it back.
  const [state] = await db.select().from(t.demoState).where(eq(t.demoState.id, 1));
  if (state?.autoRun && personaId === 'sarah' && /missed|escalat/i.test(reason)) {
    await db.update(t.demoState).set({ autoRun: false, autoRunAsked: false }).where(eq(t.demoState.id, 1));
    return 'Match and explain cash breaks missed a break, so On its own is paused until it earns it back.';
  }
  return null;
}

export async function pinReview(db: Db, personaId: string, chatId: string, msgId: number) {
  await getChat(db, chatId, personaId);
  const { m, p } = await review(db, chatId, msgId);
  await setPayload(db, m.id, { ...p, pinned: true });
  await db.update(t.keepers).set({ pinned: true }).where(eq(t.keepers.runId, p.runId));
  await db.insert(t.signals).values({ runId: p.runId, personaId, type: 'pin', payload: { skillId: 'nda', version: p.version } });
}

const LABEL: Record<string, string> = { fine: 'Matched', amber: 'Explained', red: 'Open', escalate: 'Escalate', couldnt: 'Couldn\u2019t check' };

/** The wrap-up rules on Accept (no model): edited → skill gap, couldn't check → missing context, flag only → tonight, nothing → saved answer. */
export function wrapItems(p: ReviewPayload, couldnt: string[]): WrapItem[] {
  const items: WrapItem[] = [];
  for (const [check, to] of Object.entries(p.edits)) {
    const f = p.findings.find((x) => x.check === check);
    const name = f?.name ?? check;
    if (p.docId === 'corvane' && check === 'fx' && to === 'red' && p.version < 4) items.push({ k: 'gap', state: 'ask', t: 'You marked the FX break Open because Halden charged a conversion fee: it isn\u2019t timing. That would apply to any statement.', d: 'Update Match and explain cash breaks: check for an FX fee before calling a break timing.', rule: 'FX breaks: look for a conversion fee on the statement before calling a break timing; a fee is Open until it is booked.' });
    else items.push({ k: 'gap', state: 'ask', t: `You changed \u201c${name}\u201d to ${LABEL[to]}.`, d: `Update Match and explain cash breaks so lines like this are ${LABEL[to]}?`, rule: `${name}: treat lines like this one as ${LABEL[to]}.` });
  }
  if (couldnt.length) items.push({ k: 'context', state: 'ask', t: 'The EUR statement hadn\u2019t arrived, so the EUR lines couldn\u2019t be matched.', d: 'Missing context, not a skill problem. I can wait for the EUR statement before matching.' });
  for (const [check, reason] of Object.entries(p.flags)) {
    if (p.edits[check]) continue;
    const name = p.findings.find((x) => x.check === check)?.name ?? check;
    items.push({ k: 'tonight', state: 'done', t: `You flagged \u201c${name}\u201d as \u201c${reason.toLowerCase()}\u201d without saying the rule.`, d: 'Tonight\u2019s run will look at it alongside similar cases across the team and propose a fix.' });
  }
  if (!items.length) items.push({ k: 'keeper', state: 'done', t: 'Nothing needed changing. Saved as an answer.', d: p.skillId === 'license' ? 'Match corporate action breaks needs 3 saved answers before it counts as checked.' : 'Future changes to Match and explain cash breaks are checked against this one.' });
  return items;
}

/** Accept the review: the runner records edits, flags and the saved answer, then drafts the custodian query if something isn't matched. */
export async function acceptReview(db: Db, personaId: string, chatId: string, msgId: number) {
  await getChat(db, chatId, personaId);
  const { m, p } = await review(db, chatId, msgId);
  if (p.accepted) return;
  await setPayload(db, m.id, { ...p, accepted: true });
  await resume(db, p.runId, {
    accept: true,
    edits: Object.entries(p.edits).map(([check, to]) => ({ check, to })),
    flags: Object.entries(p.flags).map(([check, reason]) => ({ check, reason })),
  });
  if (p.pinned) await db.update(t.keepers).set({ pinned: true }).where(eq(t.keepers.runId, p.runId));
  await rememberDecision(db, personaId, chatId, p);
  const r = await advanceUntilStopped(db, p.runId, runnerDeps());
  const d = await doc(db, p.docId);
  const [run] = await db.select().from(t.runs).where(eq(t.runs.id, p.runId));
  const hasDraft = r.status === 'waiting' && !!(run.state as RunState).draft;
  // "Make it required in Daily cash breaks" changes the workflow, so only its owner is offered it (`ruleOwner`).
  const own = (await ruleOwner(db, 'nda', personaId)).own;
  await add(db, chatId, personaId, 'wrap', { items: wrapItems(p, d.couldnt).map((it) => (it.k === 'context' && !own ? { ...it, notOwner: true } : it)), next: hasDraft ? 'Draft a custodian query' : null });
  if (!hasDraft && r.status === 'done') await add(db, chatId, personaId, 'note', { text: p.skillId === 'license' ? 'Matched. Book the corporate action in the ledger when you\u2019re ready; Tend never books it.' : 'Nothing to raise with the custodian. Clear the breaks in the ledger when you\u2019re ready.' });
  if (r.status === 'failed') await add(db, chatId, personaId, 'assistant', { text: `The custodian query didn\u2019t finish${await failReason(db, p.runId)}.` });
  await add(db, chatId, personaId, 'feedback', { runId: p.runId, done: false });
  // Did Lantern get a stuck run through? Counted when a run it opened for is accepted.
  const lans = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'lantern')));
  const stuck = lans.find((l) => (l.payload as { runId?: number }).runId === p.runId && ['missing_input', 'stopped_input'].includes((l.payload as { trigger?: string }).trigger ?? ''));
  if (stuck) await db.insert(t.events).values({ runId: p.runId, type: 'lantern_resolved', data: { chatId, trigger: (stuck.payload as { trigger?: string }).trigger, actions: (stuck.payload as { done?: string[] }).done ?? [] } });
  await refreshRunLantern(db, chatId);
}

/** Show the custodian query the run drafted. Tend never sends it: the person copies it into their email. */
export async function emailVendor(db: Db, personaId: string, chatId: string) {
  const c = await getChat(db, chatId, personaId);
  if (!c.runId) return;
  // Drafted once per run: a re-run in the same chat (after an accepted fix) drafts its own query.
  if (draftShown(await db.select({ kind: t.chatMessages.kind }).from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId)).orderBy(asc(t.chatMessages.id)))) return;
  const [run] = await db.select().from(t.runs).where(eq(t.runs.id, c.runId));
  const st = run.state as RunState;
  if (run.status !== 'waiting' || st.waitingFor?.kind !== 'ok' || !st.draft) return;
  const d = await doc(db, run.documentId!);
  const short = !/Kind regards/.test(st.draft.body);
  await add(db, chatId, personaId, 'user', { text: '', skillId: 'reply' });
  await add(db, chatId, personaId, 'steps', { items: [`Using ${await skillLabel(db, 'reply')}${short ? ' with your references' : ''}`] });
  await add(db, chatId, personaId, 'draft', { runId: run.id, docId: d.id, who: d.who, short, ...st.draft });
  await resume(db, run.id, { approvedDraft: st.draft });
  await advanceUntilStopped(db, run.id, runnerDeps());
  await refreshRunLantern(db, chatId);
}

/** A choice on a wrap-up item. */
export async function wrapChoice(db: Db, personaId: string, chatId: string, msgId: number, index: number, choice: 'once' | 'skip' | 'context' | 'required') {
  await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  const p = m.payload as { items: WrapItem[]; next: string | null };
  const it = p.items[index];
  if (!it || it.state !== 'ask') return;
  if (choice === 'context') {
    await db.insert(t.twinFacts).values({ personaId, section: 'skill', skillId: 'nda', text: 'Wait for the EUR statement before matching', source: 'You chose it at the end of a chat', when: 'Today', usedCount: 0 });
    it.res = 'Saved to What Tend knows: wait for the EUR statement before matching.';
  } else if (choice === 'required') {
    if (!(await ruleOwner(db, 'nda', personaId)).own) return;
    const [w] = await db.select().from(t.workflows).where(eq(t.workflows.id, 'nda'));
    await db.update(t.workflows).set({ inputs: w.inputs.map((x) => (/eur statement/i.test(x.name) ? { ...x, required: 'Required' } : x)) }).where(eq(t.workflows.id, 'nda'));
    await settleEurSuggestion(db, personaId, 'nda');
    it.res = 'Daily cash breaks now waits for the EUR statement before it matches.';
  } else it.res = choice === 'once' ? 'Kept for this answer only. Tonight\u2019s run may still learn from it.' : 'Skipped.';
  it.state = 'done';
  await setPayload(db, m.id, p as unknown as Record<string, unknown>);
}

export async function acceptCanned(db: Db, personaId: string, chatId: string, msgId: number) {
  await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  const p = m.payload as { skillId: string; ok: boolean; wrong?: boolean };
  if (p.ok || p.wrong) return;
  await setPayload(db, m.id, { ...p, ok: true });
  await db.insert(t.signals).values({ personaId, type: 'accept', payload: { skillId: p.skillId, chatId } });
  await refreshAnswerLantern(db, chatId);
}

/** Not right on a single skill's answer: saved, so tonight's run reads it and Today stops waiting on the item. */
export async function rejectCanned(db: Db, personaId: string, chatId: string, msgId: number) {
  await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  const p = m.payload as { skillId: string; ok: boolean; wrong?: boolean };
  if (p.ok || p.wrong) return;
  await setPayload(db, m.id, { ...p, wrong: true });
  await db.insert(t.signals).values({ personaId, type: 'not_right', payload: { skillId: p.skillId, chatId } });
  await refreshAnswerLantern(db, chatId);
}

export async function cannedNext(db: Db, personaId: string, chatId: string, key: string) {
  await getChat(db, chatId, personaId);
  const c = CANNED[key];
  await add(db, chatId, personaId, 'user', { text: '', skillId: c?.skill ?? key });
  await canned(db, personaId, chatId, key);
  await refreshAnswerLantern(db, chatId);
}

/** "Update the skill" on a skill-gap item: draft the rule, replay keepers, apply or hold. The result shows as an offer card. */
export async function updateSkillFromWrap(db: Db, personaId: string, day: number, chatId: string, msgId: number, index: number) {
  await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  const p = m.payload as { items: WrapItem[]; next: string | null };
  const it = p.items[index];
  if (!it || it.state !== 'ask' || it.k !== 'gap') return;
  const [skill] = await db.select().from(t.skills).where(eq(t.skills.id, 'nda'));
  const rule = await draftRule({ skillName: skill.name, correction: `${it.t} ${it.d ?? ''}`, suggested: it.rule ?? it.d ?? it.t });
  it.state = 'done';
  it.res = 'Updated below, after checking it against answers people accepted.';
  await setPayload(db, m.id, p as unknown as Record<string, unknown>);
  const [persona] = await db.select().from(t.personas).where(eq(t.personas.id, personaId));
  const r = await updateSkill(db, { skillId: 'nda', rule, source: `${persona.first}\u2019s correction in chat`, personaId, whenLabel: DAY_NAMES[day] ?? 'Today' });
  await add(db, chatId, personaId, 'offer', { skillId: 'nda', rule, version: r.version, applied: r.applied, pass: r.replay.pass, total: r.replay.total, pinnedFail: r.replay.pinnedFail, failed: r.replay.results.filter((x) => !x.ok).map((x) => ({ label: x.label, changed: x.changed })), state: r.applied ? 'done' : 'held' });
}

export async function undoSkillFromChat(db: Db, personaId: string, chatId: string, msgId: number) {
  await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  const p = m.payload as { skillId: string; version: number; state: string };
  if (p.state !== 'done') return;
  const back = await undoVersion(db, p.skillId, p.version);
  await setPayload(db, m.id, { ...p, state: 'undone', back });
}

/** After a skill change is accepted: re-run the person's chat for this document with the live version. */
export async function rerunWithLiveSkill(db: Db, personaId: string, documentId: string) {
  const [c] = await db.select().from(t.chats).where(and(eq(t.chats.personaId, personaId), eq(t.chats.documentId, documentId)));
  if (!c) return null;
  const [state] = await db.select().from(t.demoState).where(eq(t.demoState.id, 1));
  const d = await doc(db, documentId);
  const run = await startRun(db, { workflowId: 'nda', personaId, title: `${docTitle(d)}, re-run`, documentId, day: state?.day ?? 0 });
  await advanceUntilStopped(db, run.id, runnerDeps(), 1);
  const [r0] = await db.select().from(t.runs).where(eq(t.runs.id, run.id));
  if (r0.status === 'needs_input') await resume(db, run.id, { inputs: Object.fromEntries(((r0.state as RunState).missingRequired ?? []).map((n) => [n, true])) });
  await advanceUntilStopped(db, run.id, runnerDeps());
  const [after] = await db.select().from(t.runs).where(eq(t.runs.id, run.id));
  const st = after.state as RunState;
  if (!st.findings) return c.id;
  await db.update(t.chats).set({ runId: run.id, fresh: true }).where(eq(t.chats.id, c.id));
  // A Lantern left open about the earlier run would sit beside the re-run as if it were about it: close it.
  for (const l of await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, c.id), eq(t.chatMessages.kind, 'lantern')))) {
    if (!(l.payload as { dismissed?: boolean }).dismissed && lanternForOldRun(l.payload, run.id)) await setPayload(db, l.id, { ...l.payload, dismissed: true });
  }
  await add(db, c.id, personaId, 'note', { text: `Re-run with Match and explain cash breaks v1.${st.findingsBy?.version}, after you accepted the fix.` });
  await add(db, c.id, personaId, 'review', { runId: run.id, docId: documentId, version: st.findingsBy?.version ?? 1, findings: st.findings, edits: {}, flags: {}, accepted: false, pinned: false, rerun: true } satisfies ReviewPayload);
  if (st.findings.some((f) => f.check === 'ssi' && f.status === 'escalate')) await add(db, c.id, personaId, 'esc', {});
  return c.id;
}

/** Fork Match and explain cash breaks into Match corporate action breaks: a new skill for step 2 (Match the corporate action) of the Corporate action breaks workflow, not yet checked. */
export async function forkCreditNote(db: Db, personaId: string, day: number, chatId: string, msgId: number) {
  await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  if ((m.payload as { done?: boolean }).done) return;
  await ensureCreditNoteSkill(db, personaId, day);
  await setPayload(db, m.id, { ...m.payload, done: true });
  await add(db, chatId, personaId, 'forked', {});
  await refreshNoticeLantern(db, chatId);
}

/** Run the notice through the Corporate action breaks workflow with the forked skill. */
export async function checkCreditNote(db: Db, personaId: string, day: number, chatId: string, reading?: string) {
  const c = await getChat(db, chatId, personaId);
  // Once per chat (a second press does nothing), even when the chat matched a statement before.
  if (c.runId && c.workflowId === 'lic') return;
  const d = await doc(db, 'license');
  // Opened from Home, the run belongs to that item, so Today keeps it with Continue until it's done.
  const [task] = await db.select({ id: t.tasks.id }).from(t.tasks).where(and(eq(t.tasks.personaId, personaId), eq(t.tasks.day, day), eq(t.tasks.documentId, 'license')));
  const run = await startRun(db, { workflowId: 'lic', personaId, title: docTitle(d), documentId: 'license', taskId: task?.id, day });
  await db.update(t.chats).set({ runId: run.id, workflowId: 'lic', skillId: 'license' }).where(eq(t.chats.id, chatId));
  await add(db, chatId, personaId, 'steps', { items: [...(reading ? [reading] : []), `Using ${await skillLabel(db, 'license')}`, 'Finding the Larch Mining position in the fund\u2019s books'] });
  await advanceUntilStopped(db, run.id, runnerDeps());
  const [after] = await db.select().from(t.runs).where(eq(t.runs.id, run.id));
  if (after.status === 'needs_input') { await resume(db, run.id, { inputs: Object.fromEntries(((after.state as RunState).missingRequired ?? []).map((n) => [n, true])) }); await advanceUntilStopped(db, run.id, runnerDeps()); }
  const [r] = await db.select().from(t.runs).where(eq(t.runs.id, run.id));
  const st = r.state as RunState;
  if (!st.findings) return void (await add(db, chatId, personaId, 'assistant', { text: `The check didn\u2019t finish${await failReason(db, run.id)}.` }));
  await add(db, chatId, personaId, 'review', { runId: run.id, docId: 'license', skillId: 'license', version: st.findingsBy?.version ?? 1, findings: st.findings, edits: {}, flags: {}, accepted: false, pinned: false } as ReviewPayload);
  await refreshNoticeLantern(db, chatId);
}

/** Create Match corporate action breaks (forked from Match and explain cash breaks) if it doesn't exist, and make it the skill for Corporate action breaks' Match the corporate action step. */
export async function ensureCreditNoteSkill(db: Db, personaId: string, day: number) {
  const [persona] = await db.select().from(t.personas).where(eq(t.personas.id, personaId));
  const [exists] = await db.select().from(t.skills).where(eq(t.skills.id, 'license'));
  if (!exists) {
    await db.insert(t.skills).values({ id: 'license', name: 'Match corporate action breaks', description: 'Match a corporate action notice against the fund\u2019s positions: the event, the position before and after, cash in lieu, and whether it is booked. Plus the cash checks that apply.', team: 'Operations', clearedFor: 'Custodian notices and the fund\u2019s books. Confidential data, not MNPI.', notFor: 'Corporate actions already booked', inputs: 'the notice, the position before the event', outcomeMetric: 'Days from credit note received to applied', approvalRequired: false, liveVersion: 1, stats: { uses: 0, accept: 0, pick: 0, keepers: 0 }, isNew: true });
    await db.insert(t.skillVersions).values({ skillId: 'license', version: 1, body: LICENSE_BODY, change: 'Kept the cash checks that apply; added the event, position before and after, and cash in lieu', source: `Forked from Match and explain cash breaks by ${persona.first}`, check: 'Not yet checked: needs 3 saved answers', status: 'live', whenLabel: DAY_NAMES[day] ?? 'Today', createdBy: personaId });
  }
  const [tw] = await db.select().from(t.twins).where(eq(t.twins.personaId, personaId));
  if (tw && !tw.toolkit.includes('license')) await db.update(t.twins).set({ toolkit: [...tw.toolkit, 'license'] }).where(eq(t.twins.personaId, personaId));
  await db.update(t.workflowSteps).set({ kind: 'skill', skillId: 'license' }).where(and(eq(t.workflowSteps.workflowId, 'lic'), eq(t.workflowSteps.name, 'Match the corporate action')));
  // Forked from New skill, a Lantern left open in a notice chat would still offer the fork.
  if (!exists) for (const c of await db.select({ id: t.chats.id }).from(t.chats).where(eq(t.chats.documentId, 'license'))) await refreshNoticeLantern(db, c.id);
}

/** A review with corrections tells Mem0 how this person judges breaks (names stay, amounts and accounts go). */
async function rememberDecision(db: Db, personaId: string, chatId: string, p: ReviewPayload) {
  const edits = Object.entries(p.edits);
  const flags = Object.entries(p.flags).filter(([k]) => !p.edits[k]);
  if (!edits.length && !flags.length) return;
  const d = await doc(db, p.docId);
  const name = (k: string) => p.findings.find((f) => f.check === k)?.name ?? k;
  const text = [`I reviewed the ${d.who} ${d.kind === 'corporate_action' ? 'corporate action' : 'statement'} match.`, ...edits.map(([k, to]) => `I changed "${name(k)}" to ${to}: ${p.findings.find((f) => f.check === k)?.note ?? ''}`), ...flags.map(([k, why]) => `I flagged "${name(k)}" as "${why}".`)].join(' ');
  await safely('add', () => memory().add(personaId, [{ role: 'user', content: text }], { chatId, kind: 'review' }), undefined, (msg) => db.insert(t.events).values({ type: 'memory_error', data: { personaId, msg } }));
  await db.insert(t.events).values({ type: 'memory_add', data: { personaId, chatId, store: memory().kind, kind: 'review' } });
}

/** Feedback on a run the person touched: Yes, Partly or No, with reasons. Stored with the run, labelled by cause. */
const CAUSE: Record<string, string> = { 'Wrong answer': 'wrong_answer', 'Missing input': 'missing_input', 'Too slow': 'slow', 'Wrong skill': 'wrong_skill', Other: 'other' };
export async function submitFeedback(db: Db, personaId: string, chatId: string, msgId: number, answer: 'yes' | 'partly' | 'no', reasons: string[], note?: string) {
  await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  const p = m.payload as { runId?: number; done?: boolean };
  if (p.done) return;
  const clean = reasons.filter((r) => r in CAUSE).slice(0, 4);
  const cause = answer === 'yes' ? null : CAUSE[clean[0] ?? 'Other'];
  await db.insert(t.runFeedback).values({ runId: p.runId ?? null, chatId, personaId, answer, reasons: clean, note: note?.slice(0, 300) || null, cause });
  await setPayload(db, m.id, { ...m.payload, done: true, answer, reasons: clean });
  await db.insert(t.events).values({ runId: p.runId ?? null, type: 'feedback', data: { answer, reasons: clean, cause } });
}


/** "How do I…" questions and the Lantern button: the same panel, written for what's in front of her.
 *  A how-to about Tend itself gets Lantern (where it lives, what to press); anything else goes to the chat model. */
export const HOW_TO = /^(how (do|can|should|would|does) |where (do|can|is|are) |what('s| is) the way to|is there a way to|can i (make|get|set|add|turn|stop|undo|connect|share|teach)\b)/i;
type LanTodo = { label: string; action?: 'query' | 'rule' | 'ask'; href?: string };
type LanAnswer = { happened: string; todo: LanTodo[]; why: string; learn: string; learnLabel: string; topic: string };
/** What a how-to answer is about: the chat's workflow by name, the skill doing its work, and whether one of its inputs
 *  arrives late enough that the 07:30 wait rule fits. `howToContext` reads these for a chat. */
export type HowToCtx = { waitRule?: string | null; wfName?: string | null; skill?: { id: string; name: string } | null; lateInput?: boolean; owner?: string | null; onItsOwn?: OnItsOwnState | null };
/** Daily cash breaks' On its own, for the autonomy answer: whether it's on, and whether it has earned it yet. */
export type OnItsOwnState = { on: boolean; offered: boolean };
const CASH_CTX: HowToCtx = { wfName: 'Daily cash breaks', skill: { id: 'nda', name: 'Match and explain cash breaks' }, lateInput: true };
export function howTo(q: string, wf = 'nda', opts: HowToCtx = {}): LanAnswer | null {
  const x = q.toLowerCase();
  const c: HowToCtx = { ...(wf === 'nda' ? CASH_CTX : {}), ...opts };
  const settings = c.wfName ? `Open ${c.wfName} settings` : 'Open the workflow\u2019s settings';
  // "How do I stop it waiting…" asks to turn a rule off, not to add one.
  const off = /\b(stop|turn off|switch off|remove|delete|disable|without)\b/.test(x);
  // A 07:30 rule that's already on isn't offered again: say it's on instead.
  const on = c.waitRule ? ` ${c.owner ? `${c.owner}\u2019s` : 'Your'} rule \u201c${c.waitRule}\u201d is on.` : '';
  // A colleague's workflow (Mike runs Sarah's Daily cash breaks) can be read but not changed: say whose it is, offer no rule.
  const theirs = c.owner ? ` ${c.wfName ?? 'This workflow'} is ${c.owner}\u2019s: you can read its rules, and ${c.owner} changes them.` : '';
  // The 07:30 rule waits for a statement that comes late (the EUR statement); a workflow with no such input isn't offered it.
  const offerRule = !off && !on && !!c.lateInput && !c.owner;
  const fixes = { label: 'See this workflow\u2019s fix history', href: wfPath(wf, '?tab=improve') };
  const topics: [RegExp, () => LanAnswer][] = [
    // Input rules, not a skill's rule: "teach it the dividend rule" is about improving the skill.
    [/^(?!.*\b(teach|skills?|learn)\b).*(\brules?\b|\bwait(s|ing)?\b.*\b(statements?|files?|inputs?|until|\d{1,2}:\d{2})\b|\bstop\b.*\bwait(s|ing)?\b|\binputs?\b|statement.*(late|arriv))/, () => ({ topic: 'rules', happened: `You asked about input rules. They live in each workflow\u2019s settings, ${off && !c.owner ? 'where you can turn any rule off' : 'and Tend checks them before the skill runs'}.${on}${theirs}`, todo: [{ label: settings, href: wfPath(wf, '?tab=settings') }, ...(offerRule ? [{ label: 'Add a rule: wait until 07:30 for every account', action: 'rule' as const }] : [])], why: 'A rule that fails stops the run and says which rule, so nothing is matched on partial inputs.', learn: wfPath(wf, '?tab=settings'), learnLabel: 'Rules on the inputs, in this workflow\u2019s settings' })],
    [/\bundo\b|\brevert\b|\broll ?back\b|go back|\bfixes\b|fix history/, () => ({ topic: 'undo', happened: 'You asked how to undo a change. Every fix Tend applied is listed with an Undo button for 7 days.', todo: [{ label: 'See recent fixes', href: wfPath(wf, '?tab=improve') }], why: 'Undo puts the previous skill version back at once; the run history keeps both.', learn: wfPath(wf, '?tab=improve'), learnLabel: 'Fixes and their history' })],
    // How Tend decides a match, and why she can trust it: the question the whole bet rests on. Not "how do I run it" (Go to
    // Home) or "how do I make it better"; a question about the fund or the ledger account is answered elsewhere.
    [/^(?!.*\b(fund|account)\b)(how (does|do|can|would) (tend|it|the skill|\w+ skill|the (match|run|review))\b.*\b(decides?|know|match(es)?|checks?|chooses?|picks?|work out|finds?|tell|calls?|explains?)\b|how (do|can|would|should) (i|we|you) (know|trust|tell|be sure|check)\b.*\b(right|correct|match(ed|es)?|it|this)\b|\btrust\b)/, () => {
      const name = c.skill?.name ?? 'The skill';
      const records = c.skill?.id === 'nda' ? ', the expected receipts and the settlement instructions on file' : ' and the records Tend can read';
      return { topic: 'checks', happened: `You asked how Tend decides. ${name} checks each line against the fund ledger${records}. Each line it calls matched, explained or open quotes the line it\u2019s based on, and Tend checks every quote against the document before you see it.`, todo: [c.skill ? { label: `See what ${c.skill.name} is good at`, href: skillPath(c.skill.id) } : { label: 'See your workflows and skills', href: '/workflows' }], why: 'Nothing is final until you accept. Open any line\u2019s sources in the review to see the line it quotes. If a status is wrong, change it and say why: that correction is what Tend learns from.', learn: c.skill ? skillPath(c.skill.id) : '/workflows', learnLabel: c.skill ? `What ${c.skill.name} is good at, and not for` : 'Your workflows and the skills that do them' };
    }],
    // Sharing or featuring a skill is about sharing, not improving it.
    [/^(?!.*\b(share|colleagues?|feature)\b).*(\bskill\b|\bteach\b|\bcorrect\b|\bfix\b|\bbetter\b|\bwrong\b|\bmistake)/, () => ({ topic: 'improve', happened: 'You asked how to make Tend better at this. Change a result in the review and say why: that correction becomes a fix.', todo: c.skill ? [{ label: `See what ${c.skill.name} has learned`, href: skillPath(c.skill.id) }, fixes] : [fixes], why: 'Fixes are re-tested on saved answers overnight before anyone gets them, and you can undo any of them.', learn: c.skill ? skillPath(c.skill.id) : fixes.href, learnLabel: c.skill ? `What ${c.skill.name} is good at, and not for` : 'Fixes and their history' })],
    [/\bown\b|automatic|autonom|without me|auto-?run|by itself/, () => autonomyAnswer(wf, c)],
    [/\bremember|\bforget|\bmemor|knows? about me/, () => ({ topic: 'memory', happened: 'You asked about what Tend remembers. Everything it keeps about how you work is listed in Access, with Delete on each line.', todo: [{ label: 'See what Tend knows', href: '/access?tab=knows' }], why: 'Say \u201cremember that\u2026\u201d or \u201cforget\u2026\u201d in any chat. Memory never changes a skill; fixes go through review first.', learn: '/access?tab=knows', learnLabel: 'What Tend knows about your work' })],
    // Clearing or booking in the ledger is her work in the ledger system, not a connection: the chat model answers it.
    [/^(?!.*\b(clear|clearing|book|booking|post|posting)\b).*(\bconnect|\baccess\b|\bpermission|\bledger\b)/, () => ({ topic: 'access', happened: 'You asked about connecting a system. Connections and what Tend may read are in Access.', todo: [{ label: 'Open permissions', href: '/access?tab=permissions' }], why: 'Connections are read-only. With the fund ledger connected, runs start without asking you for the account.', learn: '/access?tab=permissions', learnLabel: 'Connections and permissions' })],
    [/\bshare\b|\bteam\b|colleague|\bfeature\b/, () => ({ topic: 'share', happened: 'You asked about sharing. A skill\u2019s page has Share with a colleague; your lead can feature it for the team.', todo: [c.skill ? { label: `Open ${c.skill.name}`, href: skillPath(c.skill.id) } : { label: 'See your workflows and skills', href: '/workflows' }], why: 'Sharing gives the skill, never your preferences or memories.', learn: c.skill ? skillPath(c.skill.id) : '/workflows', learnLabel: 'Sharing a skill' })],
    [/new workflow|\bcreate\b|\bautomate\b|\bset up\b|\bsop\b/, () => ({ topic: 'create', happened: 'You asked how to set up new work. Start from something Tend spotted, a sentence, or an SOP document.', todo: [{ label: 'Create a workflow', href: '/workflows/new' }], why: 'A new workflow tries itself on past examples before you turn it on, and every run stops for your review at first.', learn: '/workflows', learnLabel: 'Your workflows' })],
    [/\brun\b|\bstart\b|\bmatch\b|(attach|upload|add) (a |the )?\w* ?statement/, () => ({ topic: 'run', happened: 'You asked how to run work. Each item on Home has its workflow attached; in a chat, type @ to pick a workflow or press + to attach a statement.', todo: [{ label: 'Go to Home', href: '/' }], why: 'Tend reads, matches and drafts; you review and send.', learn: '/workflows', learnLabel: 'Your workflows and the skills that do them' })],
  ];
  const hit = topics.find(([re]) => re.test(x));
  return hit ? hit[1]() : null;
}

/** "How do I make it run on its own?": for Daily cash breaks, what its On its own switch says now (on, earned, not yet, or
 *  a colleague's) and a link to the Settings that hold it; for any other workflow, the autonomy path on its page. */
function autonomyAnswer(wf: string, c: HowToCtx): LanAnswer {
  const name = c.wfName ?? 'This workflow';
  const never = 'It never sends, approves or pays.';
  const path = { learn: wfPath(wf), learnLabel: `${name}: autonomy path` };
  const o = c.onItsOwn;
  if (!o) return { topic: 'autonomy', happened: 'You asked how a workflow runs on its own. Each one starts with one checkpoint, your review at the end, and moves along its autonomy path as trust grows.', todo: [{ label: 'See the autonomy path', href: wfPath(wf) }], why: `Tend offers On its own once 95% of its last 20 runs are accepted as they were, with nothing missed in 14 days. ${never}`, ...path };
  const asked = `You asked how ${name} runs on its own.`;
  const settings = { label: `Open ${name} settings`, href: wfPath(wf, '?tab=settings') };
  if (c.owner) return { topic: 'autonomy', happened: `${asked} It\u2019s ${c.owner}\u2019s workflow, so ${c.owner} decides. ${o.on ? 'On its own is on: statements are matched as they arrive.' : 'On its own is off: every run waits for review.'}`, todo: [{ label: 'See the autonomy path', href: wfPath(wf) }], why: `Only ${c.owner} can turn it on or off, in its settings. ${never}`, ...path };
  if (o.on) return { topic: 'autonomy', happened: `${asked} It already does: new statements are matched as they arrive, and you still clear every break.`, todo: [settings], why: `Turn On its own off in its settings to review every run again. A break you flag as missed turns it off by itself. ${never}`, ...path };
  if (o.offered) return { topic: 'autonomy', happened: `${asked} It has earned it: ${ON_ITS_OWN_BAR}. Turn On its own on in its settings.`, todo: [settings], why: `New statements would be matched as they arrive; you still clear every break, and you can turn it off there at any time. ${never}`, ...path };
  return { topic: 'autonomy', happened: `${asked} Not yet: every run waits for your review. ${ON_ITS_OWN_NOT_YET}`, todo: [settings], why: `Each run you accept as it was counts toward it, and its settings show the switch and when it will be offered. ${never}`, ...path };
}

/** The workflow a chat is about, for Lantern's links. */
async function chatWorkflow(db: Db, chatId: string) {
  const [c] = await db.select().from(t.chats).where(eq(t.chats.id, chatId));
  return c?.workflowId ?? 'nda';
}

/** The workflow's 07:30 wait rule, when it's switched on. */
async function waitRuleOn(db: Db, wf: string) {
  const [w] = await db.select({ inputRules: t.workflows.inputRules }).from(t.workflows).where(eq(t.workflows.id, wf));
  return w?.inputRules.find((r) => r.on && /07:30/.test(r.text))?.text ?? null;
}

/** Whether this person may change the workflow's input rules: only its owner does (`ownWorkflow` in actions.ts). A colleague
 *  who runs it (Mike runs Sarah's Daily cash breaks) is told whose rule it is and isn't offered one. */
export async function ruleOwner(db: Db, wf: string, personaId: string) {
  const [w] = await db.select({ ownerId: t.workflows.ownerId, name: t.workflows.name }).from(t.workflows).where(eq(t.workflows.id, wf));
  const own = !w?.ownerId || w.ownerId === personaId;
  const [o] = own || !w?.ownerId ? [] : await db.select({ first: t.personas.first }).from(t.personas).where(eq(t.personas.id, w.ownerId));
  return { own, first: o?.first ?? 'its owner', wfName: w?.name ?? 'this workflow' };
}

/** What a how-to answer in this chat is about: its workflow (Daily cash breaks when it has none), that workflow's name,
 *  the skill doing the work (the chat's own, else the workflow's first skill that exists), whether an input arrives
 *  late (the EUR statement, "usually by 07:30"), and the 07:30 rule when it's on. */
export async function howToContext(db: Db, chatId: string): Promise<{ wf: string; ctx: HowToCtx }> {
  const wf = await chatWorkflow(db, chatId);
  const [c] = await db.select({ skillId: t.chats.skillId, personaId: t.chats.personaId }).from(t.chats).where(eq(t.chats.id, chatId));
  const [w] = await db.select({ name: t.workflows.name, inputs: t.workflows.inputs }).from(t.workflows).where(eq(t.workflows.id, wf));
  const who = c ? await ruleOwner(db, wf, c.personaId) : null;
  // On its own exists for Daily cash breaks only (`OnItsOwn` in its Settings).
  const [st] = wf === 'nda' ? await db.select({ day: t.demoState.day, autoRun: t.demoState.autoRun }).from(t.demoState).where(eq(t.demoState.id, 1)) : [];
  const steps = await db.select({ kind: t.workflowSteps.kind, skillId: t.workflowSteps.skillId }).from(t.workflowSteps).where(eq(t.workflowSteps.workflowId, wf)).orderBy(asc(t.workflowSteps.position));
  const names = new Map((await db.select({ id: t.skills.id, name: t.skills.name }).from(t.skills)).map((s) => [s.id, s.name]));
  const skillId = [c?.skillId, ...steps.filter((s) => s.kind === 'skill').map((s) => s.skillId)].find((id): id is string => !!id && names.has(id));
  return {
    wf,
    ctx: { wfName: w?.name ?? null, skill: skillId ? { id: skillId, name: names.get(skillId)! } : null, lateInput: !!w?.inputs.some((i) => /07:30/.test(i.from)), waitRule: await waitRuleOn(db, wf), owner: who && !who.own ? who.first : null, onItsOwn: st ? { on: st.autoRun, offered: onItsOwnOffered(st.day) } : null },
  };
}

/** Which state a Lantern speaks for. A how-to answered from the chat's state keeps its how-to topic (`run`, for Adoption's
 *  counts) and carries the state in `about`; every other Lantern's topic is its state. */
export const lanternAbout = (p: unknown) => { const x = p as { topic?: string; about?: string }; return x.about ?? x.topic; };
/** Move a Lantern on to a new state without changing a how-to's topic. */
const retopic = (p: unknown, to: string) => ((p as { about?: string }).about ? { topic: (p as { topic?: string }).topic, about: to } : { topic: to });

/** Where a run is, in Lantern's words when it's opened by hand. Agrees with Today's note (`progressNote`). `owner` is the
 *  workflow owner's first name when the viewer runs a colleague's workflow (Mike runs Sarah's), so a rule is named as theirs. */
export function runStateLine(status: string, st: RunState, owner?: string | null): string {
  const lc = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  if (status === 'needs_input') {
    const needs = st.needs?.kind === 'inputs' ? st.needs : null;
    if (needs?.rule) return `Tend is waiting, as ${owner ? `${owner}\u2019s` : 'your'} input rule asks: \u201c${needs.rule}\u201d. Nothing has been matched yet.`;
    const miss = (needs?.missing ?? st.missingRequired ?? []).map(lc).join(' and ');
    return miss ? `This run is waiting for the ${miss} before it can match.` : 'This run is waiting for an answer from you before it can match.';
  }
  if (status === 'waiting' && st.waitingFor?.kind === 'review') return 'Tend has matched it. It\u2019s waiting for your review.';
  if (status === 'waiting' && st.waitingFor?.kind === 'ok') return `You reviewed it. Next step: ${lc(st.waitingFor.step)}. Nothing goes out without your OK.`;
  if (status === 'done') return 'This run finished. Nothing is stuck.';
  if (status === 'failed') return 'This run stopped before it finished. Ask Tend what went wrong, or run the workflow again.';
  return 'This run is still working. Its steps show in the chat as they finish.';
}

/**
 * What Lantern opened by hand offers for a run: its next step first, when it's hers to take (go to the review she
 * hasn't done, or draft the query she's cleared), then Ask and the workflow. Read again each time Lantern reopens.
 */
export function runStateTodo(run: { status: string; state: unknown; workflowId: string | null }) {
  const st = (run.state ?? {}) as RunState;
  const next = run.status === 'waiting' && st.waitingFor?.kind === 'review' ? [{ label: 'Go to the review', action: 'review' as const }]
    : run.status === 'waiting' && st.waitingFor?.kind === 'ok' && /custodian quer/i.test(st.waitingFor.step) ? [{ label: 'Draft a custodian query', action: 'draft' as const }]
    : [];
  return [...next, { label: 'Ask Tend about this run', action: 'ask' as const }, ...(run.workflowId ? [{ label: 'See the workflow', href: wfPath(run.workflowId) }] : [])];
}

/** An open "where the run is" Lantern follows the run while it stays open: after Accept or the draft, it says what's true now. */
async function refreshRunLantern(db: Db, chatId: string) {
  const lans = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'lantern')));
  for (const l of lans) {
    const lp = l.payload as { topic?: string; about?: string; runId?: number | null; dismissed?: boolean };
    if (lanternAbout(lp) !== 'run_state' || lp.dismissed || !lp.runId) continue;
    const [now] = await db.select().from(t.runs).where(eq(t.runs.id, lp.runId));
    if (now) await setPayload(db, l.id, { ...l.payload, happened: runStateLine(now.status, (now.state ?? {}) as RunState), todo: runStateTodo(now) });
  }
}

/** A corporate action notice open in a chat that hasn't matched it: what Lantern says, read from whether the skill exists
 *  (it may have been forked from New skill, not this chat). Null once the chat has matched it, or for anything else. */
async function noticeHelp(db: Db, chatId: string) {
  const [c] = await db.select().from(t.chats).where(eq(t.chats.id, chatId));
  if (!c?.documentId || (c.runId && c.workflowId === 'lic')) return null;
  const [d] = await db.select({ kind: t.documents.kind, who: t.documents.who }).from(t.documents).where(eq(t.documents.id, c.documentId));
  if (d?.kind !== 'corporate_action') return null;
  const ready = (await db.select({ id: t.skills.id }).from(t.skills).where(eq(t.skills.id, 'license'))).length > 0;
  return {
    topic: 'notice',
    happened: ready
      ? `Match corporate action breaks is ready, and the ${d.who} notice hasn\u2019t been matched yet.`
      : `This is a corporate action notice, and no skill matches corporate actions yet, so nothing has been matched. Match and explain cash breaks would look for cash and miss the position before and after the split.`,
    todo: [ready ? { label: 'Match the corporate action', action: 'match' as const } : { label: 'Fork a corporate action skill', action: 'fork' as const }, { label: 'See the workflow', href: wfPath('lic') }],
    why: ready
      ? 'The skill was forked from Match and explain cash breaks: it keeps the cash checks that apply and adds the event, the position before and after, and cash in lieu. Its first runs wait for your review.'
      : 'A skill does one kind of work. Forking Match and explain cash breaks keeps the cash checks that apply and adds the event, the position before and after, and cash in lieu. It does the matching step in Corporate action breaks.',
    learn: wfPath('lic'), learnLabel: 'Corporate action breaks and its steps',
  };
}

/** An open Lantern about a notice follows it: after the fork it offers Match; once matched it says where the run is. */
async function refreshNoticeLantern(db: Db, chatId: string) {
  const lans = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'lantern')));
  for (const l of lans) {
    if (lanternAbout(l.payload) !== 'notice') continue;
    const h = await noticeHelp(db, chatId);
    if (h) { await setPayload(db, l.id, { ...l.payload, happened: h.happened, todo: h.todo, why: h.why }); continue; }
    const [c] = await db.select().from(t.chats).where(eq(t.chats.id, chatId));
    const [run] = c?.runId ? await db.select().from(t.runs).where(eq(t.runs.id, c.runId)) : [];
    if (run) await setPayload(db, l.id, { ...l.payload, ...retopic(l.payload, 'run_state'), runId: run.id, happened: runStateLine(run.status, (run.state ?? {}) as RunState), todo: runStateTodo(run) });
  }
}

/**
 * Lantern beside a single skill's answer (a match Tend made on its own, a position file, Priya's question, a draft): most of
 * Today is answered this way, with no run. Says what the answer is, whether it waits for her, and what Accept and Not right do.
 */
export function answerHelp(card: { key?: string; ok?: boolean; wrong?: boolean }, skillName: string) {
  const c = card.key ? CANNED[card.key] : undefined;
  if (!c) return null;
  const draft = DRAFT_SKILLS.has(c.skill);
  const lc = (x: string) => x[0].toLowerCase() + x.slice(1);
  const happened = card.wrong
    ? (draft ? `You marked \u201c${c.title}\u201d not right, so don\u2019t send it as it is. Tonight\u2019s run reads it with the day\u2019s other corrections.`
      : `You marked \u201c${c.title}\u201d not right. Tend won\u2019t treat it as correct, and tonight\u2019s run reads it with the day\u2019s other corrections. Check the figures against the source before you clear anything.`)
    : card.ok
      ? (draft ? `You accepted \u201c${c.title}\u201d. Tend doesn\u2019t send it: send it from your email.` : `You accepted \u201c${c.title}\u201d. Nothing here is waiting for you.${c.next ? ` Next, Tend can ${lc(c.next[0])} from it.` : ''}`)
      : draft
        ? `\u201c${c.title}\u201d is a draft from ${skillName}. Nothing has been sent. Accept it if it reads right, then send it from your email, or press Not right if it doesn\u2019t.`
        : `\u201c${c.title}\u201d is an answer from ${skillName}, a single skill, not a workflow run. It\u2019s waiting for your review: Accept it if it\u2019s right, or Not right if it isn\u2019t.`;
  const waiting = !card.ok && !card.wrong;
  return {
    topic: 'answer',
    happened,
    todo: [
      ...(waiting ? [{ label: draft ? 'Go to the draft' : 'Go to the answer', action: 'answer' as const }] : []),
      { label: 'Ask Tend about this answer', action: 'ask' as const },
      { label: card.wrong ? `See what ${skillName} has learned` : `See what ${skillName} is good at`, href: skillPath(c.skill) },
    ],
    why: waiting
      ? 'A single skill does one step and stops for your OK. Accept saves it as a good answer; Not right is saved, and tonight\u2019s run reads it.'
      : 'Every Accept and Not right is saved with the skill that gave the answer. Tonight\u2019s run reads them, and any change to a skill is tested on saved answers before anyone gets it.',
    learn: skillPath(c.skill), learnLabel: `What ${skillName} is good at, and not for`,
  };
}

/** The latest single skill's answer in a chat, in Lantern's words; null when the chat has none. */
async function chatAnswerHelp(db: Db, chatId: string) {
  const [card] = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'canned'))).orderBy(desc(t.chatMessages.id)).limit(1);
  if (!card) return null;
  const p = card.payload as { key?: string; ok?: boolean; wrong?: boolean };
  const key = p.key ? CANNED[p.key]?.skill : undefined;
  if (!key) return null;
  const [s] = await db.select({ name: t.skills.name }).from(t.skills).where(eq(t.skills.id, key));
  return answerHelp(p, s?.name ?? key);
}

/** An open Lantern about an answer follows it: after Accept, Not right, or the next step's new answer. */
async function refreshAnswerLantern(db: Db, chatId: string) {
  const lans = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'lantern')));
  for (const l of lans) {
    const lp = l.payload as { topic?: string; dismissed?: boolean };
    if (lanternAbout(lp) !== 'answer' || lp.dismissed) continue;
    const h = await chatAnswerHelp(db, chatId);
    if (h) await setPayload(db, l.id, { ...l.payload, ...h, ...retopic(l.payload, h.topic) });
  }
}

const RUN_WHY = 'Lantern opens by itself when a run stops, an input is missing, or you ask how to do something in Tend. You can open it any time from the Lantern button or with ?.';
type FormCard = { known?: boolean; coupa?: boolean; done?: boolean };
type InputRow = [string, string, boolean, string];

/**
 * Lantern beside the statement's questions, before Match the statement (Monday 07:15, the story's first screen): Tend has
 * read the statement and checked its inputs, and nothing is matched until she confirms the fund and the account. Null once
 * the questions are answered (the run then speaks for itself).
 */
export function formHelp(form: FormCard, rows: InputRow[], fileName: string, workflowId = 'nda') {
  if (form.done) return null;
  const asks = [...(form.known ? [] : ['which fund it\u2019s for']), form.coupa ? 'the ledger account Tend found' : 'which ledger account it goes to'];
  // The ledger account is one of the questions; anything else missing is said in the inputs check above.
  const missing = rows.filter(([n, , ok]) => !ok && !/ledger/i.test(n)).map(([n]) => n.replace(/^The /, ''));
  const gap = missing.length ? ` The ${missing.join(' and ')} ${missing.length > 1 ? 'aren\u2019t' : 'isn\u2019t'} there yet; the inputs check above says what Tend does without ${missing.length > 1 ? 'them' : 'it'}.` : '';
  return {
    topic: 'form',
    happened: `Tend read ${fileName} and checked its inputs. Nothing has been matched yet: it\u2019s waiting for you to confirm ${asks.join(' and ')}, then press Match the statement.${gap}`,
    todo: [
      { label: 'Go to the questions', action: 'form' as const },
      ...(form.coupa ? [] : [{ label: 'Connect the fund ledger (read-only)', href: '/access?tab=permissions' }]),
      { label: 'See the workflow\u2019s inputs', href: wfPath(workflowId, '?tab=settings') },
    ],
    why: (form.known
      ? 'Tend asks before it matches so every line is checked against the right ledger account. It already knows the fund from your earlier answer.'
      : 'Tend asks before its first match so every line is checked against the right fund and ledger account. It remembers the fund you pick, so it won\u2019t ask again.')
      + (form.coupa ? '' : ' With the fund ledger connected, it finds the account itself.'),
    learn: wfPath(workflowId, '?tab=settings'), learnLabel: 'Inputs and rules for this workflow',
  };
}

/** The chat's latest statement questions in Lantern's words; null when there are none or they're answered. */
export async function chatFormHelp(db: Db, chatId: string) {
  const cards = await db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId)).orderBy(desc(t.chatMessages.id));
  const form = cards.find((m) => m.kind === 'form');
  if (!form || (form.payload as FormCard).done) return null;
  const inputs = cards.find((m) => m.kind === 'inputs' && m.id < form.id);
  const [c] = await db.select().from(t.chats).where(eq(t.chats.id, chatId));
  const docId = (form.payload as { docId?: string }).docId ?? c?.documentId;
  const fileName = docId ? (await doc(db, docId)).fileName : 'the statement';
  return formHelp(form.payload as FormCard, ((inputs?.payload as { rows?: InputRow[] } | undefined)?.rows ?? []), fileName, c?.workflowId ?? 'nda');
}

/** An open Lantern about the questions follows Match the statement: it then says where the run is. */
async function refreshFormLantern(db: Db, chatId: string, runId: number) {
  const lans = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'lantern')));
  const [run] = await db.select().from(t.runs).where(eq(t.runs.id, runId));
  for (const l of lans) {
    const lp = l.payload as { topic?: string; dismissed?: boolean };
    if (lanternAbout(lp) !== 'form' || lp.dismissed || !run) continue;
    await setPayload(db, l.id, { ...l.payload, ...retopic(l.payload, 'run_state'), runId, why: RUN_WHY, happened: runStateLine(run.status, (run.state ?? {}) as RunState), todo: runStateTodo(run) });
  }
}

/** A Lantern about a run the chat has moved on from: a re-run (`rerunWithLiveSkill`) puts a new run in the same chat. */
export function lanternForOldRun(payload: unknown, currentRunId: number | null) {
  const runId = (payload as { runId?: number | null }).runId;
  return typeof runId === 'number' && currentRunId !== null && runId !== currentRunId;
}

/** The stuck panel Lantern opened for this run (`openLantern`), as a state to answer from: what happened, its buttons (with any
 *  already pressed) and why. Null when the run never got one. */
function stuckFor(rows: { kind: string; payload: unknown }[], runId: number) {
  const m = rows.find((r) => r.kind === 'lantern' && ['missing_input', 'stopped_input'].includes((r.payload as { trigger?: string }).trigger ?? '') && (r.payload as { runId?: number }).runId === runId);
  if (!m) return null;
  const p = m.payload as { happened: string; todo: LanTodo[]; why: string; learn: string; learnLabel: string; done?: string[] };
  return { topic: 'stuck', happened: p.happened, todo: p.todo, why: p.why, learn: p.learn, learnLabel: p.learnLabel, ...(p.done ? { done: p.done } : {}) };
}

/** What's in front of her in a chat, in Lantern's words: a notice not matched yet, the statement's questions, the latest run,
 *  or a single skill's answer. Lantern opened by hand says this; so does a "how do I run this?" asked in the chat. */
async function chatStateHelp(db: Db, chatId: string) {
  const notice = await noticeHelp(db, chatId);
  const runMsgs = await db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId)).orderBy(desc(t.chatMessages.id));
  const runId = runMsgs.map((m) => (m.payload as { runId?: number }).runId).find((x): x is number => typeof x === 'number');
  const [run] = runId ? await db.select().from(t.runs).where(eq(t.runs.id, runId)) : [];
  // The statement's questions come before the run has a card of its own, so they're checked before the run.
  const form = notice || run ? null : await chatFormHelp(db, chatId);
  const single = notice || run || form ? null : await chatAnswerHelp(db, chatId);
  // A run that stopped for an input (held by a rule, or a required statement missing) already has Lantern's stuck panel, which
  // says whose rule it is, what to draft and to run it again once the input is in: say that, not the bare run state.
  const stuck = !notice && !form && run?.status === 'needs_input' ? stuckFor(runMsgs, run.id) : null;
  const owner = run && !stuck ? await ruleOwner(db, run.workflowId ?? 'nda', run.personaId) : null;
  const state = notice ?? form ?? single ?? stuck ?? (run ? {
    topic: 'run_state',
    happened: runStateLine(run.status, (run.state ?? {}) as RunState, owner && !owner.own ? owner.first : null),
    todo: runStateTodo(run),
    why: RUN_WHY,
    learn: run.workflowId ? wfPath(run.workflowId, '?tab=settings') : '/workflows', learnLabel: 'Inputs and rules for this workflow',
  } : null);
  return { state, run };
}

export async function askLantern(db: Db, personaId: string, chatId: string, question: string | null) {
  await getChat(db, chatId, personaId);
  const lanterns = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'lantern'))).orderBy(desc(t.chatMessages.id));
  const existing = lanterns[0];
  // Opening by hand reopens the last Lantern about the run. A how-to answer was about a question, not what's in front of her,
  // and a Lantern about an earlier run in this chat (Monday's stuck Halden run, before Wednesday's re-run) is about a run that's over.
  const current = (await db.select({ runId: t.chats.runId }).from(t.chats).where(eq(t.chats.id, chatId)))[0]?.runId ?? null;
  const reopen = question ? undefined : lanterns.find((m) => (m.payload as { trigger?: string }).trigger !== 'how_to' && !lanternForOldRun(m.payload, current));
  if (reopen) {
    if (existing.id !== reopen.id && !(existing.payload as { dismissed?: boolean }).dismissed) await setPayload(db, existing.id, { ...existing.payload, dismissed: true });
    // A "where the run is" answer is re-read on reopening: the run may have moved on since (reviewed, finished).
    const rp = reopen.payload as { topic?: string; runId?: number | null };
    if (rp.topic === 'notice') await refreshNoticeLantern(db, chatId);
    const answer = rp.topic === 'answer' ? await chatAnswerHelp(db, chatId) : rp.topic === 'form' ? await chatFormHelp(db, chatId) : null;
    // Questions answered since it was closed: say where the run is now.
    const formRun = rp.topic === 'form' && !answer ? (await db.select({ runId: t.chats.runId }).from(t.chats).where(eq(t.chats.id, chatId)))[0]?.runId : null;
    const [now] = (rp.topic === 'run_state' && rp.runId) || formRun ? await db.select().from(t.runs).where(eq(t.runs.id, formRun ?? rp.runId!)) : [];
    const fresh = rp.topic === 'notice' ? (await msgById(db, chatId, reopen.id)).payload : reopen.payload;
    await setPayload(db, reopen.id, { ...fresh, ...(answer ?? {}), ...(now ? { ...(formRun ? { topic: 'run_state', runId: now.id, why: RUN_WHY } : {}), happened: runStateLine(now.status, (now.state ?? {}) as RunState), todo: runStateTodo(now) } : {}), dismissed: false });
    // What it was opened beside, so Adoption can say where people reach for help (a stuck run's panel has no topic of its own).
    const rt = (reopen.payload as { trigger?: string }).trigger;
    const topic = rt === 'missing_input' || rt === 'stopped_input' ? 'stuck' : formRun && now ? 'run_state' : (answer?.topic ?? (fresh as { topic?: string }).topic ?? rp.topic ?? null);
    await db.insert(t.events).values({ type: 'lantern_open', data: { trigger: 'asked', topic, chatId } });
    return;
  }
  const how = question ? await howToContext(db, chatId) : null;
  const answer = question && how ? howTo(question, how.wf, how.ctx) : null;
  if (question && !answer) return; // not about Tend: the chat model answers it
  if (existing && !(existing.payload as { dismissed?: boolean }).dismissed) await setPayload(db, existing.id, { ...existing.payload, dismissed: true });
  const { state, run } = await chatStateHelp(db, chatId);
  // "How do I match this?" in a chat with the work in front of her (the notice, the statement's questions, a review, an answer)
  // is about that work: say where it stands and offer its next step, not "type @ to pick a workflow" with Go to Home. The topic
  // stays `run` for Adoption's how-to counts; `about` says which state it speaks for, so it follows the chat like the others.
  // A finished run leaves nothing to run here, so the general answer stands.
  const here = answer?.topic === 'run' && state && !(state.topic === 'run_state' && run?.status === 'done') ? { ...state, topic: 'run', about: state.topic, happened: `You asked how to run this. ${state.happened}` } : null;
  const h = here ?? answer ?? state ?? { topic: 'general', happened: 'Lantern explains what Tend is doing and where things live. It opens by itself when a run gets stuck.', todo: [{ label: 'Go to Home', href: '/' }, { label: 'See your workflows', href: '/workflows' }], why: 'Ask \u201chow do I\u2026\u201d about anything in Tend, or press ? on any chat or workflow page.', learn: '/workflows', learnLabel: 'Your workflows and the skills that do them' };
  await add(db, chatId, personaId, 'lantern', { runId: run?.id ?? null, trigger: question ? 'how_to' : 'asked', head: question ? 'You asked how' : 'You opened Lantern', ...h, dismissed: false });
  await db.insert(t.events).values({ runId: run?.id ?? null, type: 'lantern_open', data: { trigger: question ? 'how_to' : 'asked', cause: question ? 'how_to' : 'asked', topic: h.topic, chatId } });
}

/** Lantern: when a run gets stuck, a side panel explains what happened, what to do and why (spec section 9).
 *  Triggers are in code; the diagnosis is read from the run itself (which input, which rule, which workflow). */
export async function openLantern(db: Db, personaId: string, chatId: string, runId: number, trigger: 'missing_input' | 'stopped_input', custodian: string) {
  const prior = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'lantern')));
  if (prior.some((m) => ['missing_input', 'stopped_input'].includes((m.payload as { trigger?: string }).trigger ?? ''))) return;
  for (const m of prior) if (!(m.payload as { dismissed?: boolean }).dismissed) await setPayload(db, m.id, { ...m.payload, dismissed: true });
  const [run] = await db.select().from(t.runs).where(eq(t.runs.id, runId));
  const st = (run?.state ?? {}) as RunState;
  const wf = run?.workflowId ?? 'nda';
  const [w] = await db.select({ name: t.workflows.name, inputRules: t.workflows.inputRules }).from(t.workflows).where(eq(t.workflows.id, wf));
  const missing = trigger === 'stopped_input' ? (st.needs?.kind === 'inputs' ? st.needs.missing : st.missingRequired ?? []) : (st.missingOptional?.length ? st.missingOptional : ['EUR statement']);
  const what = missing.join(' and ') || 'a required input';
  const statement = /statement/i.test(what);
  const ledger = /ledger/i.test(what);
  const needs = st.needs?.kind === 'inputs' ? st.needs : null;
  const rule = needs?.rule;
  // Offer the 07:30 rule only for a late statement, only when the workflow doesn't already have it switched on,
  // and only to the workflow's owner: a colleague's press would change someone else's workflow.
  const hasWaitRule = !!w?.inputRules.some((r) => r.on && /07:30/.test(r.text));
  const who = await ruleOwner(db, wf, personaId);
  const offerRule = statement && !rule && !hasWaitRule && who.own;
  const whose = who.own ? 'your' : `${who.first}\u2019s`;
  const theirs = who.own ? '' : ` ${who.wfName} is ${who.first}\u2019s workflow, so its input rules are ${who.first}\u2019s to change.`;
  const until = rule?.match(/until (\d{1,2}:\d{2})/)?.[1];
  const happened = rule
    ? `Tend is waiting, as ${whose} input rule asks: \u201c${rule}\u201d. The ${what} hasn\u2019t arrived, so nothing has been matched yet.`
    : trigger === 'missing_input'
      ? `The ${what} hadn\u2019t arrived when the run started at 07:05, so Tend couldn\u2019t match the lines that need it. Everything else was matched.`
      : `${w?.name ?? 'The workflow'} stopped before the match: the ${what} ${missing.length > 1 ? 'are' : 'is'} required and wasn\u2019t there.`;
  const todo: LanTodo[] = ledger
    ? [{ label: 'Connect the fund ledger (read-only)', href: '/access?tab=permissions' }, { label: 'Ask Tend about this run', action: 'ask' }]
    : [
      ...(statement ? [{ label: `Draft a query asking for the ${what}`, action: 'query' as const }] : []),
      ...(offerRule ? [{ label: 'Add a rule: wait until 07:30 for every account', action: 'rule' as const }] : []),
      ...(rule ? [{ label: who.own ? 'Change or turn off the rule' : 'See the workflow\u2019s rules', href: wfPath(wf, '?tab=settings') }] : []),
      { label: 'Ask Tend about this run', action: 'ask' },
    ];
  const why = ledger
    ? 'Without ledger access Tend has to ask which account each time. Connected, the match starts on its own. It stays read-only.'
    : rule
      ? `The rule stops the run so no line is matched without the ${what}${until ? `. Waiting until ${until} means one complete match instead of a second pass` : ''}. Once it\u2019s in, run the workflow again.${theirs}`
      : statement && offerRule
        ? `${custodian} statements arrived after 07:00 on 3 of the last 10 business days. Waiting until 07:30 would have caught all three.`
        : `Tend doesn\u2019t match on partial inputs. Once the ${what} ${missing.length > 1 ? 'are' : 'is'} there, run the workflow again.${statement && !hasWaitRule ? theirs : ''}`;
  await add(db, chatId, personaId, 'lantern', {
    runId, trigger, missing,
    happened, todo, why,
    learn: wfPath(wf, '?tab=settings'), learnLabel: 'Rules on the inputs, in this workflow\u2019s settings', head: 'This run got stuck',
    dismissed: false,
  });
  await db.insert(t.events).values({ runId, type: 'lantern_open', data: { trigger, cause: rule ? 'input_rule' : 'missing_input', missing, chatId } });
}

export async function lanternAct(db: Db, personaId: string, chatId: string, msgId: number, action: 'query' | 'rule' | 'ask' | 'draft' | 'fork' | 'match' | 'close' | 'helpful' | 'not_helpful', day = 0) {
  await getChat(db, chatId, personaId);
  const m = await msgById(db, chatId, msgId);
  const p = m.payload as { done?: string[]; runId?: number; trigger?: string; topic?: string; missing?: string[] };
  const done = new Set(p.done ?? []);
  if (action === 'close') return void (await setPayload(db, m.id, { ...m.payload, dismissed: true }));
  if (action === 'helpful' || action === 'not_helpful') {
    if ((m.payload as { helpful?: unknown }).helpful !== undefined) return;
    await setPayload(db, m.id, { ...m.payload, helpful: action === 'helpful' });
    await db.insert(t.events).values({ runId: p.runId ?? null, type: 'lantern_feedback', data: { helpful: action === 'helpful', trigger: p.trigger, topic: p.topic ?? null, chatId } });
    if (action === 'not_helpful') await add(db, chatId, personaId, 'note', { text: 'Thanks. Lantern didn\u2019t cover it, so ask your question in the message box: Tend will answer from this chat. Unanswered how-to questions go to the Core AI team.' });
    return;
  }
  if (done.has(action)) return;
  // Only the workflow's owner adds its rules; a colleague's Lantern never offers it, and a stale press changes nothing.
  const ruleWf = action === 'rule' ? ((p.runId ? (await db.select({ w: t.runs.workflowId }).from(t.runs).where(eq(t.runs.id, p.runId)))[0]?.w : null) ?? (await chatWorkflow(db, chatId))) : null;
  if (ruleWf && !(await ruleOwner(db, ruleWf, personaId)).own) return;
  done.add(action);
  await setPayload(db, m.id, { ...m.payload, done: [...done] });
  await db.insert(t.events).values({ runId: p.runId ?? null, type: 'lantern_action', data: { action, trigger: p.trigger, chatId } });
  const [run] = p.runId ? await db.select().from(t.runs).where(eq(t.runs.id, p.runId)) : [];
  if (action === 'query') await cannedNext(db, personaId, chatId, 'lanternQuery');
  if (action === 'draft') await emailVendor(db, personaId, chatId);
  if (action === 'fork') {
    // The chat's own card does the fork (and says so), or, with no card to follow, the fork and its note.
    const ws = (await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.kind, 'wrongskill')))).find((x) => !(x.payload as { done?: boolean }).done);
    if (ws) await forkCreditNote(db, personaId, day, chatId, ws.id);
    else { await ensureCreditNoteSkill(db, personaId, day); await add(db, chatId, personaId, 'forked', {}); await refreshNoticeLantern(db, chatId); }
  }
  if (action === 'match') await checkCreditNote(db, personaId, day, chatId);
  if (action === 'rule') {
    const wf = run?.workflowId ?? (await chatWorkflow(db, chatId));
    const [w] = await db.select().from(t.workflows).where(eq(t.workflows.id, wf));
    // Add the rule, or switch it back on if it's there but off.
    const has = w?.inputRules.some((r) => /07:30/.test(r.text));
    if (w && (!has || w.inputRules.some((r) => /07:30/.test(r.text) && !r.on))) await db.update(t.workflows).set({ inputRules: has ? w.inputRules.map((r) => (/07:30/.test(r.text) ? { ...r, on: true } : r)) : [...w.inputRules, { text: 'Wait until 07:30 for every account\u2019s statement', on: true, source: 'Added from Lantern' }] }).where(eq(t.workflows.id, wf));
    await settleEurSuggestion(db, personaId, wf);
  }
  if (action === 'ask') {
    const st = (run?.state ?? {}) as RunState;
    const who = run ? await ruleOwner(db, run.workflowId ?? 'nda', personaId) : null;
    const held = st.needs?.kind === 'inputs' && st.needs.rule ? ` ${who && !who.own ? `${who.first}\u2019s` : 'Your'} input rule \u201c${st.needs.rule}\u201d is holding it.` : '';
    if (!run && lanternAbout(p) === 'answer') return void (await add(db, chatId, personaId, 'assistant', { text: 'Ask me anything about this answer in the message box below: why a figure is what it is, what to check against the source, or what to do next. I\u2019ll answer from this chat.' }));
    if (!run || !st.findings?.length) return void (await add(db, chatId, personaId, 'assistant', { text: run?.status === 'needs_input' ? `The run is waiting for the ${(p.missing ?? (st.needs?.kind === 'inputs' ? st.needs.missing : [])).join(' and ') || 'missing input'} before it can match anything.${held} Once it\u2019s there, run the workflow again.` : 'Ask me anything about this run in the message box below: what a status means, why a line was matched, or what to do next. I\u2019ll answer from this run\u2019s results.' }));
    const n = (s: string) => st.findings!.filter((f) => f.status === s).length;
    const miss = (p.missing ?? []).join(' and ');
    // The rule tip goes only to the owner, and only while the rule isn't on.
    const ruleOn = done.has('rule') || !!(await waitRuleOn(db, run.workflowId ?? 'nda')) || !who?.own;
    await add(db, chatId, personaId, 'assistant', { text: `The run checked ${st.findings.length} things: ${n('fine')} matched, ${n('amber')} explained, ${n('red')} open${n('couldnt') ? `, and ${n('couldnt')} not checked${miss ? ` because the ${miss} wasn\u2019t in yet` : ''}` : ''}. ${miss ? `Once the ${miss} arrives, run the workflow again${ruleOn ? '' : ', or add the 07:30 rule so it waits next time'}.` : 'Open a line\u2019s sources in the review to see why it was called that way.'}` });
  }
}
