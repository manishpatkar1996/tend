// Free-text replies in chat. The chat's cards are turned into plain text so the model sees what the person sees:
// the document, the inputs check, the findings with their final statuses, the wrap-up, the draft.
import { and, asc, eq, sql } from 'drizzle-orm';
import { generateText, streamText, stepCountIs, type LanguageModel, type ModelMessage, type SystemModelMessage } from 'ai';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { docMeta } from '@/lib/queries';
import { costOf, llmMode, liveModel, mockModel, mockToolModel } from '@/lib/ai/models';
import { memoryTools, readOnlyTools, readSkillFor, recentRunsFor, skillChangesFor, type SkillChangeRead, webTools, WEB_SEARCH_COST, TOOL_LABEL, TOOL_DONE, type MemoryChange } from '@/lib/ai/tools';
import { memory, safely, type Remembered } from '@/lib/ai/memory';
import { assistantStable, assistantTurn } from '@/lib/ai/prompts';
import { DAYS } from '@/lib/session';
import { composerData } from '@/lib/queries';
import { CANNED } from '@/lib/skills/fixtures';
import type { Finding } from '@/lib/runner/types';
import { chatFormHelp, ruleOwner, runStateLine, type ReviewPayload, type WrapItem } from './service';
import type { RunState } from '@/lib/runner/types';
import { draftShown } from './draft-shown';
import { versionLabel } from '@/lib/version-status';
import { teamStuckFor, type StuckRead } from '@/lib/team-stuck';

type Row = typeof t.chatMessages.$inferSelect;
const LABEL: Record<string, string> = { fine: 'Matched', amber: 'Explained', red: 'Open', escalate: 'Escalate', couldnt: 'Couldn\u2019t check' };

/** Workflow and skill names by id, so the model reads names, never internal ids. */
type Names = { wf: Map<string, string>; sk: Map<string, string> };
const vs = (n: number) => `v1.${n}`;

/** One card as the text the model reads. Every card the chat shows has a line here, so the model knows what the person saw. */
function cardText(m: Row, docs: Map<string, { fileName: string; who: string }>, names: Names, latestReview = true): string | null {
  const p = m.payload as Record<string, unknown>;
  const skill = (id: unknown) => names.sk.get(String(id ?? 'nda')) ?? 'the skill';
  switch (m.kind) {
    case 'steps': return `[Steps] ${(p.items as string[]).join('; ')}`;
    case 'wfstart': return `[Workflow started: ${names.wf.get(String(p.workflowId ?? 'nda')) ?? 'Daily cash breaks'}] Asked which statement to run.${p.picked ? ` Picked ${docs.get(p.picked as string)?.fileName}.` : ' None picked yet.'}`;
    case 'inputs': return `[Inputs check] ${(p.rows as [string, string, boolean, string][]).map(([n, , ok, note]) => `${n}: ${ok ? 'found' : 'missing'} (${note})`).join('; ')}. ${p.note}`;
    case 'form': return `[Questions before the match] Fund: ${p.entity}. Ledger account: ${p.po}. Counterparty type: ${p.vendorKind}. ${p.done ? 'Answered, so the match ran.' : 'Not answered yet: nothing has been matched. The match runs when the person confirms these and presses Match the statement.'}`;
    case 'review': {
      const r = p as unknown as ReviewPayload;
      if (!latestReview) {
        // An earlier review: the counts are enough. The latest review is the one questions are about.
        const n = (st: string) => r.findings.filter((f) => (r.edits[f.check] ?? f.status) === st).length;
        return `[Earlier review by ${skill(r.skillId)} ${vs(r.version)} on ${docs.get(r.docId)?.who} ${r.skillId === 'license' ? 'notice' : 'statement'}: ${n('fine')} matched, ${n('amber')} explained, ${n('red')} open. ${r.accepted ? 'Accepted.' : 'Not accepted.'}]`;
      }
      const lines = r.findings.map((f: Finding) => {
        const st = r.edits[f.check] ?? f.status;
        return `- ${f.name ?? f.check}: ${LABEL[st]}${r.edits[f.check] ? ` (changed by the person from ${LABEL[f.status]})` : ''}${r.flags[f.check] ? ` (flagged: ${r.flags[f.check]})` : ''}. ${f.note}${f.quote ? ` [line ${f.line}: "${f.quote}"]` : ''}`;
      });
      return `[Review: ${skill(r.skillId)} ${vs(r.version)} on ${docs.get(r.docId)?.who} ${r.skillId === 'license' ? 'notice' : 'statement'}. ${r.accepted ? 'Accepted by the person.' : 'Not accepted yet.'}${r.pinned ? ' Pinned as a saved answer.' : ''}]\n${lines.join('\n')}`;
    }
    case 'wrap': return `[What Tend took from the chat] ${(p.items as WrapItem[]).map((i) => `${i.k}: ${i.t}${i.res ? ` (${i.res})` : ''}`).join(' | ')}`;
    case 'draft': return `[Draft email to ${p.who}, not sent]\n${p.body}`;
    case 'canned': { const k = CANNED[p.key as string]; return k ? `[${k.title}${p.ok ? ', accepted' : p.wrong ? ', marked not right by the person: don\u2019t treat it as correct; tonight\u2019s run looks at it' : ''}]\n${k.body}` : null; }
    case 'how': return '[Listed skills for cash breaks: Match and explain cash breaks, Draft a custodian query, Match position breaks]';
    case 'wrongskill': return `[Said this is a corporate action, not a cash statement; Match and explain cash breaks is the wrong skill. Some of its checks still apply. No corporate action skill yet${names.sk.has('license') ? ' at the time; Match corporate action breaks has been forked since' : ''}.]`;
    case 'note': return `[Note] ${p.text}`;
    case 'lantern': return `[Lantern opened: ${p.head ?? 'the run got stuck'}] What happened: ${p.happened} Why: ${p.why}`;
    case 'offer': {
      const o = p as { skillId?: string; rule: string; version: number; pass: number; total: number; pinnedFail?: number; state: string; back?: number };
      if (o.state === 'undone') return `[Skill change undone by the person: ${skill(o.skillId)} is back to ${vs(o.back ?? o.version - 1)}. The rule "${o.rule}" no longer applies.]`;
      if (o.state === 'held') return `[Skill change from the person's correction, not applied: ${o.pass} of ${o.total} saved answers would still be right${o.pinnedFail ? ', and a pinned answer would change' : ''}, so ${skill(o.skillId)} stays as it is. Tonight's run looks at it with similar cases. Proposed rule: "${o.rule}"]`;
      return `[Skill updated from the person's correction: ${skill(o.skillId)} ${vs(o.version)}, rule added: "${o.rule}". ${o.total ? `Checked against ${o.total} saved answers: ${o.pass} still right.` : 'No saved answers to check against yet.'} Applied; everyone using the skill gets it from now on. The person can undo it.]`;
    }
    case 'esc': return '[Routed to Treasury: Halden\u2019s wire used settlement instructions that aren\u2019t on the approved list. Treasury confirms them by call-back, using the number already on file, before anything settles. Nothing was paid or sent.]';
    case 'forked': return `[Forked Match and explain cash breaks into ${skill('license')} v1.1, which now does step 2, Match the corporate action, in the Corporate action breaks workflow. It keeps the cash checks that apply and adds the event, the position before and after, and cash in lieu. Marked not yet checked until it has 3 accepted answers.]`;
    case 'feedback': return p.done ? `[Feedback on this run: ${p.answer}${(p.reasons as string[] | undefined)?.length ? `, ${(p.reasons as string[]).join(', ')}` : ''}]` : null;
    default: return null;
  }
}

/** How many recent turns go to the model word for word. Older turns are shortened to a line each (the full chat stays in the database). */
const KEEP_TURNS = 14;
const clip = (x: string, n: number) => (x.length > n ? x.slice(0, n - 1).trimEnd() + '\u2026' : x);

/** The chat as model messages: the person's words as user turns, everything Tend showed as assistant turns. */
export async function chatMessagesFor(db: Db, chatId: string): Promise<ModelMessage[]> {
  const rows = await db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId)).orderBy(asc(t.chatMessages.id));
  const docs = new Map((await db.select(docMeta).from(t.documents)).map((d) => [d.id, d]));
  const names: Names = {
    wf: new Map((await db.select({ id: t.workflows.id, name: t.workflows.name }).from(t.workflows)).map((w) => [w.id, w.name])),
    sk: new Map((await db.select({ id: t.skills.id, name: t.skills.name }).from(t.skills)).map((k) => [k.id, k.name])),
  };
  const lastReview = rows.filter((r) => r.kind === 'review').pop()?.id;
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  const push = (role: 'user' | 'assistant', text: string) => {
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += '\n\n' + text;
    else out.push({ role, content: text });
  };
  for (const m of rows) {
    const p = m.payload as Record<string, unknown>;
    if (m.kind === 'user') {
      const wf = p.workflowId ? names.wf.get(p.workflowId as string) : undefined;
      const sk = p.skillId ? names.sk.get(p.skillId as string) : undefined;
      const bits = [wf ? `(chose the workflow ${wf})` : '', sk ? `(chose the skill ${sk})` : '', p.documentId ? `(attached ${docs.get(p.documentId as string)?.fileName})` : '', String(p.text ?? '')].filter(Boolean);
      push('user', bits.join(' ') || '(no text)');
    } else if (m.kind === 'assistant') { if (!p.error) push('assistant', String(p.text)); }
    else { const c = cardText(m, docs, names, m.id === lastReview); if (c) push('assistant', c); }
  }
  if (out[0]?.role === 'assistant') out.unshift({ role: 'user', content: '(opened this chat)' });
  if (out.length <= KEEP_TURNS) return out;
  // Long chat: keep the recent turns verbatim, and the gist of the rest, so the model's attention goes to what matters now.
  let cut = out.length - KEEP_TURNS;
  if (out[cut].role === 'assistant') cut++;
  const gist = out.slice(0, cut).map((m) => `- ${m.role === 'user' ? 'Person' : 'Tend'}: ${clip(m.content.replace(/\s+/g, ' '), 180)}`).join('\n');
  return [{ role: 'user', content: `(Earlier in this chat, shortened to a line each:)\n${gist}` }, { role: 'assistant', content: 'Noted.' }, ...out.slice(cut)];
}

/** A deterministic reply for mock mode, built from the same context the model would get. */
export type MockDoc = { title: string; who: string; kind: string; lines: [number, string, string][] };
/** A single skill's answer in the chat (Priya's question, the position file, a draft nudge): its card, with the next step it offers. */
export type MockAnswer = { title: string; body: string; next: string | null; draft: boolean; ok: boolean; wrong?: boolean };
/**
 * A statement's run before it has a review: `form` is Lantern's account of the questions still waiting (what Tend did, why
 * it asks), `runLine` where a run stopped without a review stands (held by a rule, a required input missing).
 */
export type MockRun = { form?: { happened: string; why: string } | null; runLine?: string | null };
/** A corporate action notice's chat: the corporate action skill's name once it's forked, else null (no skill does the match yet). */
export type MockNotice = { notice?: { skill: string | null } };
export function mockReply(text: string, ctx: { title: string; review?: ReviewPayload; who?: string; hasDraft: boolean; workflowStarted: boolean; doc?: MockDoc; workflows?: string[]; answer?: MockAnswer } & MockRun & MockNotice) {
  const r = ctx.review;
  // Daily cash breaks is already running on this statement (its questions, a stop, or a review): don't offer to start it.
  const running = !!(ctx.form || ctx.runLine || r);
  const status = (f: Finding) => r!.edits[f.check] ?? f.status;
  // A corporate action is a notice, and nothing on it is queried: the next step is booking it.
  const notice = r?.skillId === 'license' || ctx.doc?.kind === 'corporate_action';
  const cite = (f: Finding) => `${f.name ?? f.check}${f.line ? ` (line ${f.line})` : ''}: ${f.note.replace(/\.?$/, '.')}`;
  if (r && /explained/i.test(text)) {
    const ex = r.findings.filter((f) => ['amber', 'couldnt'].includes(status(f)));
    return ex.length ? `${ex.length === 1 ? 'One line is' : `${ex.length} lines are`} explained: ${ex.length === 1 ? 'it differs' : 'they differ'} from the ledger, and Tend found the reason on the ${notice ? 'notice' : 'statement'}:\n${ex.map((f) => `- ${cite(f)}`).join('\n')}\n\nIf a reason looks wrong, tap the status to change it.` : 'Nothing is explained. Every line is matched or open.';
  }
  if (/after (sending|i send|you send)|sent the query/i.test(text)) {
    return `Send it from your email: Tend drafts, it never sends. When ${ctx.who ?? 'the custodian'} replies, clear the break in the ledger. Until then it stays open, and a break still open after a few days comes up in the Weekly aged-breaks review.`;
  }
  // Clearing or booking is hers, in the ledger system: Tend's connections are read-only.
  if (/\b(clear|clearing|book|booking|post|posting)\b.*\bledger\b|\bledger\b.*\b(clear|book|post)/i.test(text)) {
    if (notice) return `In your ledger system, when you\u2019re ready: Tend reads the ledger but never books anything.${r ? ' The review above has the position before and after the event to book from.' : ' Match the notice first, so you book from a checked position.'}`;
    if (!r) return 'In your ledger system, once a break is matched or explained: Tend reads the ledger but never writes to it, so clearing is yours.';
    const open = r.findings.filter((f) => status(f) === 'red').length;
    return `In your ledger system: Tend reads the ledger but never writes to it, so clearing is yours. Clear the matched and explained lines from the review${open ? `, and keep the ${open === 1 ? 'open line' : `${open} open lines`} until ${ctx.who ?? 'the custodian'} answers ${ctx.hasDraft ? 'the query above' : 'your query'}` : ''}.${r.accepted ? '' : ' Accept the review first, so what you clear is what you checked.'}`;
  }
  if (/(which|what) workflow/i.test(text)) {
    if (ctx.doc?.kind === 'corporate_action') {
      const ca = ctx.workflows?.find((w) => /corporate action/i.test(w));
      if (!ca) return 'None of your workflows handles corporate action notices yet. Forking the skill Match and explain cash breaks covers most of it.';
      // Matched already, or not yet: before the fork no skill does the workflow's match step, so a run would stop there,
      // and after it the notice is already here, so the button above matches it (@ would ask for the notice again).
      const sk = ctx.notice?.skill;
      if (r) return `${ca}. ${sk ?? 'Its skill'} has matched this notice: the review is above.`;
      if (!sk) return `${ca}, but no skill does its match step yet, so a run would stop there. Press Fork Match and explain cash breaks into a corporate action skill above: the new skill keeps the cash checks that apply, adds the position before and after, and does that step.`;
      return `${ca}, and ${sk} now does its match step. Press Match the corporate action with it above to match this notice.`;
    }
    if (running && ctx.doc) return `Daily cash breaks, and it\u2019s already running on ${ctx.doc.who}\u2019s statement. ${ctx.form ? 'Answer the questions above and press Match the statement: it matches every line to the fund ledger, explains each break with the line it came from, then waits for your review.' : r ? 'Its review is above.' : ctx.runLine}`;
    return `Daily cash breaks. It gathers the inputs, matches ${ctx.doc ? `${ctx.doc.who}\u2019s statement` : 'the statement'} to the fund ledger, explains each break with the line it came from, and drafts a query for anything still open. Type @ and pick it to run it here.`;
  }
  if (ctx.doc && /what does (this|the) (statement|notice|document|file) (show|say)|what(\u2019s|'s| is) in (this|the) (statement|notice|document|file)/i.test(text)) {
    const d = ctx.doc;
    const first = d.lines.slice(0, 6);
    return `${d.title}. It has ${d.lines.length} lines${d.lines.length > first.length ? `; the first ${first.length}` : ''}:\n${first.map(([n, h, x]) => `- Line ${n}, ${h}: ${x}`).join('\n')}\n\nAsk about any line${d.kind !== 'statement' ? '' : ctx.form ? ', or answer the questions above and press Match the statement to match it to the ledger' : running ? '' : ', or type @ and pick Daily cash breaks to match it to the ledger'}.`;
  }
  // Before the match: why Tend asks about the fund and the ledger account, in the words Lantern uses.
  if (ctx.form && /\bwhy\b.*\b(ask|questions?|fund|ledger|account)\b|what.*\bquestions\b/i.test(text)) return `${ctx.form.why} Nothing is matched until you press Match the statement.`;
  if (/what can tend do/i.test(text)) {
    return 'For cash breaks, the Daily cash breaks workflow does the morning\u2019s matching: it gathers the statement, the ledger and the expected receipts, matches every line and explains each break with the line it came from, waits for your review, then drafts a query to the custodian for anything still open. Nothing is saved until you accept, and nothing is sent. Attach a statement with +, or type @ to start.';
  }
  if (r && /needs? my decision|decide|before i accept/i.test(text)) {
    if (r.accepted) return 'Nothing. You accepted the review.';
    const look = r.findings.filter((f) => status(f) !== 'fine');
    return `${look.length ? `Check ${look.length === 1 ? 'this line' : `these ${look.length} lines`}, then Accept:\n${look.map((f) => `- ${cite(f)}`).join('\n')}` : 'Every line matched.'}\n\nIf a status is wrong, tap it to change it, or flag the line. Your changes are what Tend learns from.`;
  }
  if (r && ((/\bopen\b/i.test(text) && /why|what|which|still/i.test(text)) || /\bwhich\b.*\b(need|needs)\b.*\b(query|chas)/i.test(text))) {
    const open = r.findings.filter((f) => status(f) === 'red');
    return open.length ? `${open.length === 1 ? 'One line is' : `${open.length} lines are`} open, because Tend couldn\u2019t match ${open.length === 1 ? 'it' : 'them'} to the ledger:\n${open.map((f) => `- ${cite(f)}`).join('\n')}` : 'Nothing is open. Every line is matched or explained.';
  }
  if (r && /who.*(query|ask|contact)/i.test(text)) {
    const open = r.findings.filter((f) => status(f) === 'red');
    return open.length ? `${ctx.who ?? 'The custodian'}, since the open ${open.length === 1 ? 'line is' : 'lines are'} on their statement. Draft a custodian query writes it for you to send from your email.` : 'No one: nothing is open.';
  }
  // A typed ask for the custodian query that the run can't show yet (or has shown): the chat service shows the draft itself
  // when it's ready (`draftReady`), so here it's too early, already done, or nothing to query.
  if (/\b(draft|write)\b.*\b(query|email|reply)\b|custodian query|email the vendor/i.test(text)) {
    if (ctx.hasDraft) return `The custodian query is drafted above. Send it from your email: Tend drafts, it never sends.`;
    if (ctx.form) return 'Not yet: nothing is matched. Answer the questions above and press Match the statement. Once you\u2019ve reviewed the lines and pressed Accept, Tend drafts a query for anything still open.';
    if (ctx.runLine) return `Not yet. ${ctx.runLine}`;
    if (r) {
      const open = r.findings.filter((f) => status(f) === 'red');
      if (notice) return 'There\u2019s nothing to query: a corporate action is booked in the ledger, not queried. Tend never books it.';
      if (!open.length) return 'Nothing is open, so there\u2019s nothing to query.';
      const lines = open.length === 1 ? 'the open line' : `the ${open.length} open lines`;
      return r.accepted
        ? `Press Draft a custodian query under the review: it writes the query for ${lines} to ${ctx.who ?? 'the custodian'}.`
        : `After you accept the review. Check the lines, press Accept, then Draft a custodian query writes it for ${lines}:\n${open.map((f) => `- ${cite(f)}`).join('\n')}`;
    }
    if (ctx.answer) {
      const a = ctx.answer;
      if (a.draft) return `${a.title} is above. Send it from your email: Tend drafts, it never sends.`;
      if (a.wrong) return 'You marked this answer as not right, so check the numbers against the source before drafting a query from it.';
      if (a.next && /query|draft/i.test(a.next)) return `Press Next: ${a.next} under the answer: it drafts from what the answer found.`;
    }
    return 'Attach the custodian\u2019s statement with + and Daily cash breaks matches it. Once you accept the review, Tend drafts a query for anything still open.';
  }
  if (/summar|status|where are we|what.*(left|next)/i.test(text)) {
    if (ctx.review) {
      const f = ctx.review.findings.map((x) => ctx.review!.edits[x.check] ?? x.status);
      const n = (s: string) => f.filter((x) => x === s).length;
      const next = !ctx.review.accepted ? ''
        : notice ? ' Next: book the corporate action in the ledger; Tend never books it.'
        : ctx.hasDraft ? ' The custodian query is drafted; send it from your email, then clear the breaks in the ledger.'
        : n('red') ? ' Next: Draft a custodian query, then clear the breaks in the ledger.'
        : ' Nothing is open, so there\u2019s nothing to query.';
      return `${ctx.title}: ${n('fine')} lines matched, ${n('amber')} explained, ${n('red')} open. ${ctx.review.accepted ? 'You accepted the review.' : 'The review is waiting for you to accept it.'}${next}`;
    }
    if (ctx.form) return ctx.form.happened;
    if (ctx.runLine) return ctx.runLine;
    if (ctx.answer) {
      const a = ctx.answer;
      // Marked not right: no next step that builds on it, and a draft isn't ready to send.
      if (a.wrong) return a.draft
        ? `You marked this draft as not right, so don\u2019t send it as it is: edit it in your email first. Tonight\u2019s run looks at what was wrong.`
        : `You marked this answer as not right, so check it against the source yourself before you clear anything. Tonight\u2019s run looks at what was wrong.`;
      if (a.draft) return `${a.title} is ready${a.ok ? ' and accepted' : ''}. Send it from your email: Tend drafts, it never sends.`;
      const [head, ...rest] = a.body.split('\n').filter((l) => l.trim());
      const list = head.endsWith(':') ? `\n${rest.map((l) => `- ${l.replace(/^\s*[\u2022-]\s*/, '')}`).join('\n')}` : '';
      return `${a.title}: ${head}${list}${a.ok ? '\n\nYou accepted it.' : ''}${a.next ? `${a.ok ? ' ' : '\n\n'}Next: ${a.next}.` : ''}`;
    }
    // A notice the cash skill turned down: nothing matched, and the next step is the fork, or the match with the forked skill.
    if (ctx.notice && ctx.doc?.kind === 'corporate_action') return ctx.notice.skill
      ? `Nothing is matched yet. ${ctx.notice.skill} is ready for this notice: press Match the corporate action with it above, then review the result.`
      : 'Nothing is matched yet. Match and explain cash breaks stopped because this is a corporate action, not a cash statement, and there\u2019s no corporate action skill yet. Press Fork Match and explain cash breaks into a corporate action skill above, then match the notice with it.';
    if (ctx.workflowStarted) return 'You started Daily cash breaks, but there are no new statements in the custodian inbox to run it on. Attach a statement with + and I\u2019ll gather the inputs, match it and draft a custodian query for anything still open.';
    return 'Nothing has run in this chat yet. Attach a document with +, or type @ to run a workflow or use a skill.';
  }
  return 'I can explain the checks, summarise where this stands, or tell you which workflow fits. To run work, type @ for a workflow or skill, or press + to attach a document.';
}

/** In mock mode, "what did my last runs find?" reads the runs with the recentRuns tool, as the live model would, and answers from them. */
export function mockRunsText(r: Awaited<ReturnType<typeof recentRunsFor>>) {
  if (!Array.isArray(r)) return 'Nothing has run for you yet. Attach a statement with + and Daily cash breaks will match it.';
  const top = r.slice(0, 3);
  const answers = top.filter((x) => x.skill).length;
  const what = answers === top.length ? (top.length === 1 ? 'answer' : `${top.length} answers`) : answers ? `${top.length} runs and answers` : top.length === 1 ? 'run' : `${top.length} runs`;
  const line = (x: (typeof top)[number]) => {
    if (!x.skill) return `- ${x.title}${x.when ? ` (${x.when})` : ''}: ${(x.result ?? (x.status === 'done' ? 'Finished' : 'Not finished yet')).replace(/\.?$/, '.')}`;
    const by = x.skill.replace(/ \(.*$/, '');
    const status = x.status === 'accepted' ? ' You accepted it.' : x.status.startsWith('waiting') ? ` It\u2019s ${x.status}.` : '';
    return `- ${x.title}${x.when ? ` (${x.when}, ${by})` : ` (${by})`}: ${(x.result ?? '').replace(/([^.\u2026])$/, '$1.')}${status}`;
  };
  return `Your last ${what}, newest first:\n${top.map(line).join('\n')}`;
}

/** Questions about what a skill has learned or which version is live. In mock mode they read the skill with readSkill. */
export const SKILL_ASK = /\b(learn(ed|t|s)?|versions?|what('s| has)? changed in (the|this|that) skill|skill('s)? (changes|history)|my (fix|fixes|correction|corrections))\b/i;

/**
 * In mock mode, "has the skill learned my fix?" reads the skill with the readSkill tool, as the live model would, and
 * answers from its versions: what runs use now, what the night suggested that isn't live, and what was undone. When the
 * suggestion is this person's to accept (`yoursToAccept`), it says where.
 */
export function mockSkillText(r: Awaited<ReturnType<typeof readSkillFor>>, o: { yoursToAccept?: boolean } = {}) {
  if ('error' in r) return `I couldn\u2019t find that skill. Skills here include ${(r.skills ?? []).slice(0, 4).join(', ')}.`;
  // Lower-case the first letter after a colon, but not an abbreviation's ("FX breaks: ...").
  const change = (v: { change: string }) => (/^[A-Z][a-z]/.test(v.change) ? v.change.charAt(0).toLowerCase() + v.change.slice(1) : v.change).replace(/\.$/, '');
  const item = (v: { version: string; change: string }) => `${v.version} (${change(v)})`;
  const live = r.history.find((v) => v.status === versionLabel('live'));
  const waiting = r.history.filter((v) => v.status === versionLabel('proposed'));
  const undone = r.history.filter((v) => v.status === versionLabel('undone'));
  const held = r.history.filter((v) => v.status === versionLabel('held'));
  const earlier = r.history.filter((v) => v.status === versionLabel('superseded')).slice(0, 1);
  const list = (xs: typeof waiting) => xs.map(item).join('; ');
  return [
    `${r.name} is on **${r.liveVersion}**${live ? `: ${change(live)}` : ''}. Every run uses it.`,
    waiting.length ? `Suggested, not live yet: ${list(waiting)}. No run uses ${waiting.length === 1 ? 'it' : 'them'} until accepted${o.yoursToAccept ? ': accept in What Tend learned on Home' : ''}.` : '',
    held.length ? `Held, not applied: ${list(held)}.` : '',
    undone.length ? `Undone: ${list(undone)}.` : '',
    earlier.length ? `Learned before that: ${list(earlier)}.` : '',
  ].filter(Boolean).join(' ');
}

/**
 * In mock mode, "What did Tend learn this week?" in a chat with no skill (from Home, or a new chat) reads every skill's
 * changes with the skillChanges tool, as the live model would: what went live, what is suggested and not live (with
 * where to accept it, for the person it was suggested to), what was held and what was undone.
 */
export function mockChangesText(r: Awaited<ReturnType<typeof skillChangesFor>>, o: { yoursToAccept?: string[] } = {}) {
  if (!r.changes.length) return 'No skill has changed this week yet. When someone corrects or flags a result in a review, Tend tries a fix that night and checks it against saved answers before suggesting it.';
  const change = (c: { change: string }) => (/^[A-Z][a-z]/.test(c.change) ? c.change.charAt(0).toLowerCase() + c.change.slice(1) : c.change).replace(/\.$/, '');
  const item = (c: SkillChangeRead) => `${c.skill} ${c.version} (${change(c)}), ${c.when}`;
  const by = (status: string) => r.changes.filter((c) => c.status === versionLabel(status));
  const learned = r.changes.filter((c) => c.learned);
  const waiting = by('proposed');
  const mine = waiting.some((c) => o.yoursToAccept?.includes(c.skill));
  const list = (xs: SkillChangeRead[]) => xs.map(item).join('; ');
  return [
    learned.length ? `Learned this week: ${list(learned)}. Every run uses ${learned.length === 1 ? 'it' : 'them'}.` : 'Nothing has gone live this week yet.',
    waiting.length ? `Suggested, not live yet: ${list(waiting)}. No run uses ${waiting.length === 1 ? 'it' : 'them'} until accepted${mine ? ': accept in What Tend learned on Home' : ''}.` : '',
    by('held').length ? `Held, not applied: ${list(by('held'))}.` : '',
    by('undone').length ? `Undone: ${list(by('undone'))}.` : '',
  ].filter(Boolean).join(' ');
}

/**
 * "Where do people get stuck?": Alex's question, about the team (not "why is my run stuck?", which is about her run).
 * In mock mode it reads whereStuck, as the live model would.
 */
export const STUCK_ASK = /\b(people|team|everyone|colleagues|operations|analysts)\b.*\b(stuck|struggl\w*|blocked)\b|\bslow\w* (the team|people|operations) down\b/i;

/** In mock mode, the whereStuck answer: the top reason with what helps, then the rest, as team totals. */
export function mockStuckText(r: StuckRead) {
  const end = (x: string) => x.replace(/\.?$/, '.');
  const [top, ...rest] = r.reasons;
  return `Across Operations this week, Lantern opened most for ${top.reason.toLowerCase()} (${top.people} people). ${end(top.whatHelps)} The other reasons:\n${rest.map((x) => `- ${x.reason}, ${x.people} people. ${end(x.whatHelps)}`).join('\n')}\n\nThese are team totals, never anyone\u2019s name, preferences or memories.`;
}

/** In mock mode, "remember …" and "forget …" call the memory tools the way the live model would. */
export function mockMemoryModel(text: string, remembered: Remembered[]): LanguageModel | null {
  const r = /^\s*(?:please\s+)?remember(?:\s+that)?\s+(.{3,300}?)[.\s]*$/i.exec(text);
  if (r) {
    const fact = r[1].charAt(0).toUpperCase() + r[1].slice(1);
    return mockToolModel([{ toolName: 'remember', input: { fact } }], `Saved. I\u2019ll remember that ${r[1]}. You can see it, or delete it, in Access › What Tend knows.`);
  }
  if (/^\s*(?:please\s+)?forget\b/i.test(text)) {
    if (!remembered.length) return mockModel('I don\u2019t have anything saved about that, so there\u2019s nothing to forget.');
    return mockToolModel([{ toolName: 'forget', input: { ids: [remembered[0].id] } }], `Done. I\u2019ve forgotten that ${remembered[0].text.charAt(0).toLowerCase() + remembered[0].text.slice(1)}`);
  }
  return null;
}

const CACHE = { anthropic: { cacheControl: { type: 'ephemeral' as const } } };

/** What the chat shows while a reply is being made. */
export type ReplyEvent = { t: 'status'; text: string } | { t: 'text'; d: string } | { t: 'tool'; name: string; label: string };

type ReplyOpts = { model?: LanguageModel; web?: boolean; defer?: (f: () => Promise<unknown>) => void };

/**
 * Everything a reply needs, assembled in the order that keeps Claude's prompt cache warm (see docs/HARNESS.md):
 * 1. stable instructions (cached), 2. the chat's document (cached), 3. the conversation, older turns shortened, with a
 * breakpoint before the newest message, 4. this turn's context (day, memories) on the newest message.
 */
async function prepareReply(db: Db, personaId: string, chatId: string, o: ReplyOpts) {
  const claimed = await db.update(t.chatMessages)
    .set({ payload: sql`${t.chatMessages.payload} - 'awaitingReply'` })
    .where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.personaId, personaId), sql`${t.chatMessages.payload} ->> 'awaitingReply' = 'true'`))
    .returning();
  const asked = claimed.pop();
  if (!asked) return null;
  // The question is claimed now, so a failure from here on must still leave an answer (an error with Ask again), or
  // the question sits there with nothing under it and no way to ask again.
  try {
    return await gatherReply(db, personaId, chatId, o, asked);
  } catch (e) {
    return { failed: e instanceof Error ? e.message : String(e), asked };
  }
}

/** The skill a question about learning is about: one it names (longest name first), else the chat's own. "What changed
 *  in <a skill>?" counts too; "what changed" alone is more often about the statement. Null if it isn't such a question. */
async function askedSkill(db: Db, text: string, chatSkill: string | undefined) {
  const all = await db.select({ id: t.skills.id, name: t.skills.name }).from(t.skills);
  const named = all.sort((a, b) => b.name.length - a.name.length).find((x) => text.toLowerCase().includes(x.name.toLowerCase()));
  if (!SKILL_ASK.test(text) && !(named && /\bwhat('s| has)? changed\b|\bwhat\u2019s new\b|\bwhat's new\b/i.test(text))) return null;
  const id = named?.id ?? chatSkill;
  return id ? all.find((x) => x.id === id)?.name ?? null : null;
}

async function gatherReply(db: Db, personaId: string, chatId: string, o: ReplyOpts, asked: Row) {
  const [chat] = await db.select().from(t.chats).where(eq(t.chats.id, chatId));
  const [persona] = await db.select().from(t.personas).where(eq(t.personas.id, personaId));
  const [twin] = await db.select().from(t.twins).where(eq(t.twins.personaId, personaId));
  const [state] = await db.select().from(t.demoState);
  const facts = (await db.select().from(t.twinFacts).where(and(eq(t.twinFacts.personaId, personaId), eq(t.twinFacts.status, 'ok')))).filter((f) => f.section !== 'skill').map((f) => f.text);
  const cd = await composerData(db, personaId, twin?.toolkit ?? []);
  const text = String((asked.payload as { text?: string }).text ?? '');
  const live = llmMode() === 'live' && !o.model;
  const web = o.web ?? live;
  const logErr = (msg: string) => db.insert(t.events).values({ type: 'memory_error', data: { personaId, chatId, msg } });

  // Memory: search with the question and what the chat is about, so "what did Ravi say?" in the Northbridge chat finds Northbridge memories.
  const t0 = Date.now();
  const query = [text, chat?.title].filter(Boolean).join(' \u2014 ');
  const factSet = new Set(facts.map((f) => f.toLowerCase().trim()));
  const found: Remembered[] = await safely('search', () => memory().search(personaId, query, 8), [], logErr);
  const remembered = found.filter((m, i, a) => !factSet.has(m.text.toLowerCase().trim()) && a.findIndex((x) => x.text === m.text) === i).slice(0, 5);
  await db.insert(t.events).values({ type: 'memory_search', data: { personaId, chatId, store: memory().kind, found: remembered.length, ms: Date.now() - t0, memories: remembered.map((m) => m.text) } });

  const instructions: SystemModelMessage = { role: 'system', content: assistantStable({ person: { name: persona.name, role: persona.role, team: persona.team }, facts, workflows: cd.workflows, skills: cd.skills, web }), providerOptions: CACHE };
  const history = await chatMessagesFor(db, chatId);
  const messages: ModelMessage[] = [];
  let doc: MockDoc | undefined;
  if (chat?.documentId) {
    const [d] = await db.select().from(t.documents).where(eq(t.documents.id, chat.documentId));
    if (d) {
      doc = { title: d.title, who: d.who, kind: d.kind, lines: d.lines };
      const docText = `(The document in this chat, ${d.fileName}:)\n${d.lines.map(([n, h, x]) => `Line ${n}. ${h}: ${x}`).join('\n')}`;
      // An uploaded PDF goes to the model too, so it can read the layout; line numbers refer to the text above.
      messages.push({ role: 'user', content: d.fileData ? [{ type: 'text', text: docText }, { type: 'file', data: d.fileData, mediaType: d.mediaType ?? 'application/pdf', filename: d.fileName }] : docText, providerOptions: CACHE }, { role: 'assistant', content: 'Noted.' });
    }
  }
  const turn = assistantTurn({ today: DAYS[state?.day ?? 0], remembered: remembered.map((m) => ({ id: m.id, text: m.text })) });
  history.forEach((m, i) => {
    const isLast = i === history.length - 1;
    if (isLast && m.role === 'user') messages.push({ role: 'user', content: `${m.content}\n\n${turn}` });
    else messages.push(i === history.length - 2 ? { ...m, providerOptions: CACHE } as ModelMessage : m);
  });

  const rows = await db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId)).orderBy(asc(t.chatMessages.id));
  const review = rows.filter((r) => r.kind === 'review').pop()?.payload as unknown as ReviewPayload | undefined;
  const ans = rows.filter((r) => r.kind === 'canned').pop()?.payload as { key?: string; ok?: boolean; wrong?: boolean } | undefined;
  const k = ans?.key ? CANNED[ans.key] : undefined;
  const answer: MockAnswer | undefined = k && { title: k.title, body: k.body, next: k.next?.[0] ?? null, draft: k.skill === 'reply' || k.skill === 'email', ok: !!ans?.ok, wrong: !!ans?.wrong };
  const who = review && !live && !o.model ? (await db.select({ who: t.documents.who }).from(t.documents).where(eq(t.documents.id, review.docId)))[0]?.who : undefined;
  // Mock mode: a statement's run that has no review yet (its questions, or a stop) is summed up as Lantern would.
  const form = !live && !o.model && !review ? await chatFormHelp(db, chatId) : null;
  const [stopped] = !live && !o.model && !review && !form && chat?.runId ? await db.select().from(t.runs).where(eq(t.runs.id, chat.runId)) : [];
  const stoppedBy = stopped ? await ruleOwner(db, stopped.workflowId ?? 'nda', personaId) : null;
  const runLine = stopped ? runStateLine(stopped.status, (stopped.state ?? {}) as RunState, stoppedBy && !stoppedBy.own ? stoppedBy.first : null) : null;
  // Mock mode: a corporate action notice's chat knows whether the corporate action skill has been forked yet.
  const notice = !live && !o.model && doc?.kind === 'corporate_action' ? { skill: (await db.select({ name: t.skills.name }).from(t.skills).where(eq(t.skills.id, 'license')))[0]?.name ?? null } : undefined;
  const runsText = !live && !o.model && /\b(last|recent|latest|my) runs?\b/i.test(text) ? mockRunsText(await recentRunsFor(db, personaId)) : null;
  // Mock mode: "has it learned my fix?" reads the skill the question names, else the chat's own skill: its review's (a
  // statement's review carries no skillId: it's Match and explain cash breaks, as in `cardText`) or its answer's.
  const skillAsked = !live && !o.model && !runsText ? await askedSkill(db, text, review ? review.skillId ?? 'nda' : k?.skill) : null;
  const yoursToAccept = !!skillAsked && (await db.select({ tag: t.proposals.tag }).from(t.proposals).where(and(eq(t.proposals.personaId, personaId), eq(t.proposals.kind, 'skill_change'), eq(t.proposals.status, 'open')))).some((x) => x.tag?.includes(skillAsked));
  const skillText = skillAsked ? mockSkillText(await readSkillFor(db, skillAsked), { yoursToAccept }) : null;
  // Mock mode: the same question in a chat with no skill and no document (from Home, or a new chat) is about every skill.
  const weekAsked = !live && !o.model && !runsText && !skillAsked && !chat?.documentId && !review && !k && SKILL_ASK.test(text);
  const open = weekAsked ? await db.select({ tag: t.proposals.tag }).from(t.proposals).where(and(eq(t.proposals.personaId, personaId), eq(t.proposals.kind, 'skill_change'), eq(t.proposals.status, 'open'))) : [];
  const weekText = weekAsked ? mockChangesText(await skillChangesFor(db), { yoursToAccept: (await db.select({ name: t.skills.name }).from(t.skills)).map((x) => x.name).filter((n) => open.some((x) => x.tag?.includes(n))) }) : null;
  // Mock mode: "where do people get stuck?" from a chat with no document, review or answer is about the team.
  const stuckText = !live && !o.model && !runsText && !skillAsked && !weekAsked && !chat?.documentId && !review && !k && STUCK_ASK.test(text) ? mockStuckText(await teamStuckFor(db, personaId)) : null;
  const model = o.model ?? (live ? liveModel('skill') : mockMemoryModel(text, remembered)
    ?? (runsText ? mockToolModel([{ toolName: 'recentRuns', input: {} }], runsText)
      : skillText ? mockToolModel([{ toolName: 'readSkill', input: { skill: skillAsked } }], skillText)
      : weekText ? mockToolModel([{ toolName: 'skillChanges', input: {} }], weekText)
      : stuckText ? mockToolModel([{ toolName: 'whereStuck', input: {} }], stuckText)
      : mockModel(mockReply(text, { title: chat?.title ?? 'This chat', review, who: who ?? doc?.who, hasDraft: draftShown(rows), workflowStarted: rows.some((r) => r.kind === 'wfstart'), doc, workflows: cd.workflows.map((w) => w.name), answer, form, runLine, notice }))));
  const changes: MemoryChange[] = [];
  const tools = { ...readOnlyTools(db, personaId), ...memoryTools(personaId, changes), ...(web ? webTools() : {}) };
  return { asked, text, instructions, messages, model, tools, remembered, changes, logErr };
}
type Prepared = Awaited<ReturnType<typeof gatherReply>>;
type Outcome = { text: string; usage?: { inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number; cacheWriteTokens?: number } }; toolsUsed: string[]; sources: { url: string; title: string }[]; error?: string; stopped?: boolean };

/** A reply that failed: logged, and saved as an error the person can Ask again from. */
async function saveFailure(db: Db, personaId: string, chatId: string, askedId: number, error: string) {
  await db.insert(t.events).values({ type: 'chat_error', data: { chatId, personaId, msg: error } });
  const [m] = await db.insert(t.chatMessages).values({ chatId, personaId, kind: 'assistant', payload: { text: 'I couldn\u2019t answer that just now.', error: true, detail: error.slice(0, 200), askedId } }).returning();
  return m;
}

/** Save the reply, log what it cost, and hand the turn to memory. */
async function finishReply(db: Db, personaId: string, chatId: string, p: Prepared, r: Outcome, o: ReplyOpts) {
  if (r.error) return saveFailure(db, personaId, chatId, p.asked.id, r.error);
  const searches = r.toolsUsed.filter((n) => n === 'webSearch').length;
  const cost = (costOf('skill', r.usage) ?? 0) + searches * WEB_SEARCH_COST;
  await db.insert(t.events).values({ type: 'chat_reply', data: { chatId, personaId, inputTokens: r.usage?.inputTokens ?? null, outputTokens: r.usage?.outputTokens ?? null, cacheRead: r.usage?.inputTokenDetails?.cacheReadTokens ?? null, cacheWrite: r.usage?.inputTokenDetails?.cacheWriteTokens ?? null, cost, tools: r.toolsUsed, searches, sources: r.sources.length, stopped: !!r.stopped } });
  for (const c of p.changes) await db.insert(t.events).values({ type: c.kind === 'saved' ? 'memory_remember' : 'memory_forget', data: { personaId, chatId, store: memory().kind, text: c.text } });
  const payload = { text: r.text || 'I don\u2019t have an answer for that.', remembered: p.remembered.map((x) => x.text), ...(r.stopped ? { stopped: true } : {}), ...(r.sources.length ? { sources: r.sources } : {}), ...(p.changes.length ? { memory: p.changes } : {}), ...(r.toolsUsed.some((n) => TOOL_DONE[n]) ? { tools: [...new Set(r.toolsUsed)].flatMap((n) => (TOOL_DONE[n] ? [TOOL_DONE[n]] : [])) } : {}) };
  const [m] = await db.insert(t.chatMessages).values({ chatId, personaId, kind: 'assistant', payload }).returning();
  // A turn that saved or deleted memories on purpose isn't also sent for extraction: "forget X" must not bring X back.
  if (r.stopped || r.toolsUsed.some((n) => n === 'remember' || n === 'forget' || n === 'recall')) return m;
  const save = async () => {
    await safely('add', () => memory().add(personaId, [{ role: 'user', content: p.text }, { role: 'assistant', content: r.text }], { chatId, kind: 'chat' }), undefined, p.logErr);
    await db.insert(t.events).values({ type: 'memory_add', data: { personaId, chatId, store: memory().kind, kind: 'chat' } });
  };
  if (o.defer) o.defer(save); else await save();
  return m;
}

const sourcesOf = (list: { sourceType: string; url?: string; title?: string }[]) => {
  const seen = new Set<string>();
  return list.flatMap((x) => (x.sourceType === 'url' && x.url && !seen.has(x.url) && seen.add(x.url) ? [{ url: x.url, title: x.title ?? new URL(x.url).hostname }] : [])).slice(0, 6);
};
const call = (p: Prepared) => ({ model: p.model, telemetry: { isEnabled: true, functionId: 'chat-reply' }, instructions: p.instructions, messages: p.messages, maxOutputTokens: 1200, tools: p.tools, stopWhen: stepCountIs(6) });

/** Answer the person's last message, if it's still waiting for a reply. Safe to call twice: only one call answers. */
export async function replyToChat(db: Db, personaId: string, chatId: string, o: ReplyOpts = {}) {
  const p = await prepareReply(db, personaId, chatId, o);
  if (!p) return null;
  if ('failed' in p) return saveFailure(db, personaId, chatId, p.asked.id, p.failed);
  let r: Outcome;
  try {
    const res = await generateText(call(p));
    r = { text: res.text.trim(), usage: (res.totalUsage ?? res.usage) as Outcome['usage'], toolsUsed: res.steps.flatMap((st) => st.toolCalls.map((c) => c.toolName)), sources: sourcesOf(res.sources as never) };
  } catch (e) {
    r = { text: '', toolsUsed: [], sources: [], error: e instanceof Error ? e.message : String(e) };
  }
  return finishReply(db, personaId, chatId, p, r, o);
}

/** The same answer, streamed: status lines while Tend reads or looks things up, then the words as they're written. */
export async function streamReply(db: Db, personaId: string, chatId: string, o: ReplyOpts & { signal?: AbortSignal; onEvent: (e: ReplyEvent) => void; shouldStop?: () => Promise<boolean> }) {
  o.onEvent({ t: 'status', text: 'Reading the chat' });
  const p = await prepareReply(db, personaId, chatId, o);
  if (!p) return null;
  if ('failed' in p) return saveFailure(db, personaId, chatId, p.asked.id, p.failed);
  if (p.remembered.length) o.onEvent({ t: 'status', text: `Using ${p.remembered.length} thing${p.remembered.length === 1 ? '' : 's'} Tend remembers` });
  let text = '';
  const toolsUsed: string[] = [];
  let r: Outcome;
  // Stop comes from the Stop button (a flag in the database, so it works whichever server holds the stream), or from
  // the caller's signal. Leaving the page doesn't stop it: the answer is still saved.
  const ac = new AbortController();
  o.signal?.addEventListener('abort', () => ac.abort());
  const poll = o.shouldStop ? setInterval(async () => { try { if (await o.shouldStop!()) ac.abort(); } catch { /* keep going */ } }, 400) : null;
  try {
    const res = streamText({ ...call(p), abortSignal: ac.signal });
    for await (const part of res.stream) {
      if (part.type === 'text-delta') { text += part.text; o.onEvent({ t: 'text', d: part.text }); }
      else if (part.type === 'tool-input-start' || part.type === 'tool-call') {
        if (part.type === 'tool-call') toolsUsed.push(part.toolName);
        else o.onEvent({ t: 'tool', name: part.toolName, label: TOOL_LABEL[part.toolName] ?? 'Looking that up' });
      } else if (part.type === 'error') throw part.error;
    }
    r = { text: text.trim(), usage: (await res.usage) as Outcome['usage'], toolsUsed, sources: sourcesOf((await res.sources) as never) };
  } catch (e) {
    if (ac.signal.aborted) r = { text: text.trim() || 'Stopped.', toolsUsed, sources: [], stopped: true };
    else r = { text: '', toolsUsed, sources: [], error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (poll) clearInterval(poll);
  }
  return finishReply(db, personaId, chatId, p, r, o);
}

/** Ask again after a failed reply: drops the error and puts the question back in the queue. */
export async function retryReply(db: Db, personaId: string, chatId: string, errorMsgId: number) {
  const [m] = await db.select().from(t.chatMessages).where(and(eq(t.chatMessages.id, errorMsgId), eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.personaId, personaId)));
  const p = m?.payload as { error?: boolean; askedId?: number } | undefined;
  if (!m || !p?.error || !p.askedId) return false;
  await db.delete(t.chatMessages).where(eq(t.chatMessages.id, m.id));
  await db.update(t.chatMessages).set({ payload: sql`${t.chatMessages.payload} || '{"awaitingReply": true}'::jsonb` }).where(and(eq(t.chatMessages.id, p.askedId), eq(t.chatMessages.chatId, chatId)));
  return true;
}

/** The Stop button: asks the reply being written in this chat to stop where it is. */
export async function requestStop(db: Db, personaId: string, chatId: string) {
  await db.insert(t.events).values({ type: 'chat_stop', data: { chatId, personaId } });
}
/** Whether Stop was pressed for this chat after the given time. */
export async function stopRequested(db: Db, chatId: string, since: Date) {
  const r = await db.select({ id: t.events.id }).from(t.events).where(and(eq(t.events.type, 'chat_stop'), sql`${t.events.data} ->> 'chatId' = ${chatId}`, sql`${t.events.at} > ${since.toISOString()}`)).limit(1);
  return r.length > 0;
}
