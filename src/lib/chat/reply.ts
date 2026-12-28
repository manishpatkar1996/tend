// Free-text replies in chat. The chat's cards are turned into plain text so the model sees what the person sees:
// the document, the inputs check, the findings with their final statuses, the wrap-up, the draft.
import { and, asc, eq, sql } from 'drizzle-orm';
import { generateText, stepCountIs, type LanguageModel, type ModelMessage } from 'ai';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { docMeta } from '@/lib/queries';
import { costOf, llmMode, liveModel, mockModel, mockToolModel } from '@/lib/ai/models';
import { memoryTools, readOnlyTools, webTools, WEB_SEARCH_COST, type MemoryChange } from '@/lib/ai/tools';
import { memory, safely, type Remembered } from '@/lib/ai/memory';
import { assistantSystem } from '@/lib/ai/prompts';
import { DAYS } from '@/lib/session';
import { composerData } from '@/lib/queries';
import { CANNED } from '@/lib/skills/fixtures';
import type { Finding } from '@/lib/runner/types';
import type { ReviewPayload, WrapItem } from './service';

type Row = typeof t.chatMessages.$inferSelect;
const LABEL: Record<string, string> = { fine: 'Matched', amber: 'Explained', red: 'Open', escalate: 'Escalate', couldnt: 'Couldn\u2019t check' };

/** One card as the text the model reads. */
function cardText(m: Row, docs: Map<string, { fileName: string; who: string }>): string | null {
  const p = m.payload as Record<string, unknown>;
  switch (m.kind) {
    case 'steps': return `[Steps] ${(p.items as string[]).join('; ')}`;
    case 'wfstart': return `[Workflow started: Daily cash breaks] Asked which statement to run.${p.picked ? ` Picked ${docs.get(p.picked as string)?.fileName}.` : ' None picked yet.'}`;
    case 'inputs': return `[Inputs check] ${(p.rows as [string, string, boolean, string][]).map(([n, , ok, note]) => `${n}: ${ok ? 'found' : 'missing'} (${note})`).join('; ')}. ${p.note}`;
    case 'form': return `[Questions before the match] Fund: ${p.entity}. Ledger account: ${p.po}. Counterparty type: ${p.vendorKind}. ${p.done ? 'Answered.' : 'Not answered yet.'}`;
    case 'review': {
      const r = p as unknown as ReviewPayload;
      const lines = r.findings.map((f: Finding) => {
        const st = r.edits[f.check] ?? f.status;
        return `- ${f.name ?? f.check}: ${LABEL[st]}${r.edits[f.check] ? ` (changed by the person from ${LABEL[f.status]})` : ''}${r.flags[f.check] ? ` (flagged: ${r.flags[f.check]})` : ''}. ${f.note}${f.quote ? ` [line ${f.line}: "${f.quote}"]` : ''}`;
      });
      return `[Review: Match and explain cash breaks v1.${r.version} on ${docs.get(r.docId)?.who} statement. ${r.accepted ? 'Accepted by the person.' : 'Not accepted yet.'}${r.pinned ? ' Pinned as a saved answer.' : ''}]\n${lines.join('\n')}`;
    }
    case 'wrap': return `[What Tend took from the chat] ${(p.items as WrapItem[]).map((i) => `${i.k}: ${i.t}${i.res ? ` (${i.res})` : ''}`).join(' | ')}`;
    case 'draft': return `[Draft email to ${p.who}, not sent]\n${p.body}`;
    case 'canned': { const k = CANNED[p.key as string]; return k ? `[${k.title}${p.ok ? ', accepted' : ''}]\n${k.body}` : null; }
    case 'how': return '[Listed skills for cash breaks: Match and explain cash breaks, Draft a custodian query, Match position breaks]';
    case 'wrongskill': return '[Said this is a corporate action, not a cash statement; Match and explain cash breaks is the wrong skill. Some of its checks still apply. No corporate action skill yet.]';
    case 'note': return `[Note] ${p.text}`;
    case 'lantern': return `[Lantern opened: ${p.head ?? 'the run got stuck'}] What happened: ${p.happened} Why: ${p.why}`;
    case 'feedback': return p.done ? `[Feedback on this run: ${p.answer}${(p.reasons as string[] | undefined)?.length ? `, ${(p.reasons as string[]).join(', ')}` : ''}]` : null;
    default: return null;
  }
}

/** The chat as model messages: the person's words as user turns, everything Tend showed as assistant turns. */
export async function chatMessagesFor(db: Db, chatId: string): Promise<ModelMessage[]> {
  const rows = await db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId)).orderBy(asc(t.chatMessages.id));
  const docs = new Map((await db.select(docMeta).from(t.documents)).map((d) => [d.id, d]));
  const out: ModelMessage[] = [];
  const push = (role: 'user' | 'assistant', text: string) => {
    const last = out[out.length - 1];
    if (last && last.role === role && typeof last.content === 'string') last.content += '\n\n' + text;
    else out.push({ role, content: text });
  };
  for (const m of rows) {
    const p = m.payload as Record<string, unknown>;
    if (m.kind === 'user') {
      const bits = [p.workflowId ? `(chose the workflow ${p.workflowId === 'nda' ? 'Daily cash breaks' : p.workflowId})` : '', p.skillId ? `(chose the skill ${p.skillId})` : '', p.documentId ? `(attached ${docs.get(p.documentId as string)?.fileName})` : '', String(p.text ?? '')].filter(Boolean);
      push('user', bits.join(' ') || '(no text)');
    } else if (m.kind === 'assistant') push('assistant', String(p.text));
    else { const c = cardText(m, docs); if (c) push('assistant', c); }
  }
  if (out[0]?.role === 'assistant') out.unshift({ role: 'user', content: '(opened this chat)' });
  return out;
}

/** A deterministic reply for mock mode, built from the same context the model would get. */
function mockReply(text: string, ctx: { title: string; review?: ReviewPayload; hasDraft: boolean; workflowStarted: boolean }) {
  if (/summar|status|where are we|what.*(left|next)/i.test(text)) {
    if (ctx.review) {
      const f = ctx.review.findings.map((x) => ctx.review!.edits[x.check] ?? x.status);
      const n = (s: string) => f.filter((x) => x === s).length;
      return `${ctx.title}: ${n('fine')} lines matched, ${n('amber')} explained, ${n('red')} open. ${ctx.review.accepted ? 'You accepted the review.' : 'The review is waiting for you to accept it.'}${ctx.hasDraft ? ' The custodian query is drafted; send it from your email, then clear the breaks in the ledger.' : ctx.review.accepted ? ' Next: Draft a custodian query, then clear the breaks in the ledger.' : ''}`;
    }
    if (ctx.workflowStarted) return 'You started Daily cash breaks, but there are no new statements in the custodian inbox to run it on. Attach a statement with + and I\u2019ll gather the inputs, match it and draft a custodian query for anything still open.';
    return 'Nothing has run in this chat yet. Attach a document with +, or type @ to run a workflow or use a skill.';
  }
  return 'I can explain the checks, summarise where this stands, or tell you which workflow fits. To run work, type @ for a workflow or skill, or press + to attach a document.';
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

/** Answer the person's last message, if it's still waiting for a reply. Safe to call twice: only one call answers. */
export async function replyToChat(db: Db, personaId: string, chatId: string, o: { model?: LanguageModel; web?: boolean; defer?: (f: () => Promise<unknown>) => void } = {}) {
  const claimed = await db.update(t.chatMessages)
    .set({ payload: sql`${t.chatMessages.payload} - 'awaitingReply'` })
    .where(and(eq(t.chatMessages.chatId, chatId), eq(t.chatMessages.personaId, personaId), sql`${t.chatMessages.payload} ->> 'awaitingReply' = 'true'`))
    .returning();
  const asked = claimed.pop();
  if (!asked) return null;
  const [chat] = await db.select().from(t.chats).where(eq(t.chats.id, chatId));
  const [persona] = await db.select().from(t.personas).where(eq(t.personas.id, personaId));
  const [twin] = await db.select().from(t.twins).where(eq(t.twins.personaId, personaId));
  const [state] = await db.select().from(t.demoState);
  const facts = (await db.select().from(t.twinFacts).where(and(eq(t.twinFacts.personaId, personaId), eq(t.twinFacts.status, 'ok')))).filter((f) => f.section !== 'skill').map((f) => f.text);
  const cd = await composerData(db, personaId, twin?.toolkit ?? []);
  const asked0 = String((asked.payload as { text?: string }).text ?? '');
  const live = llmMode() === 'live' && !o.model;
  const web = o.web ?? live;
  const logErr = (msg: string) => db.insert(t.events).values({ type: 'memory_error', data: { personaId, chatId, msg } });
  const t0 = Date.now();
  const remembered: Remembered[] = await safely('search', () => memory().search(personaId, asked0, 5), [], logErr);
  await db.insert(t.events).values({ type: 'memory_search', data: { personaId, chatId, store: memory().kind, found: remembered.length, ms: Date.now() - t0, memories: remembered.map((m) => m.text) } });
  const system = assistantSystem({ person: { name: persona.name, role: persona.role, team: persona.team }, facts, workflows: cd.workflows, skills: cd.skills, today: DAYS[state?.day ?? 0], remembered: remembered.map((m) => ({ id: m.id, text: m.text })), web });
  const messages = await chatMessagesFor(db, chatId);
  if (chat?.documentId) {
    const [d] = await db.select().from(t.documents).where(eq(t.documents.id, chat.documentId));
    if (d) {
      const text = `(The document in this chat, ${d.fileName}:)\n${d.lines.map(([n, h, x]) => `Line ${n}. ${h}: ${x}`).join('\n')}`;
      // An uploaded PDF goes to the model too, so it can read the layout; line numbers refer to the text above.
      messages.unshift({ role: 'user', content: d.fileData ? [{ type: 'text', text }, { type: 'file', data: d.fileData, mediaType: d.mediaType ?? 'application/pdf', filename: d.fileName }] : text }, { role: 'assistant', content: 'Noted.' });
    }
  }
  const rows = await db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId));
  const review = rows.filter((r) => r.kind === 'review').pop()?.payload as unknown as ReviewPayload | undefined;
  const text = String((asked.payload as { text?: string }).text ?? '');
  const model = o.model ?? (live ? liveModel('skill') : mockMemoryModel(text, remembered) ?? mockModel(mockReply(text, { title: chat?.title ?? 'This chat', review, hasDraft: rows.some((r) => r.kind === 'draft'), workflowStarted: rows.some((r) => r.kind === 'wfstart') })));
  let answer: string;
  const changes: MemoryChange[] = [];
  let sources: { url: string; title: string }[] = [];
  let toolsUsed: string[] = [];
  try {
    const tools = { ...readOnlyTools(db, personaId), ...memoryTools(personaId, changes), ...(web ? webTools() : {}) };
    const res = await generateText({ model, telemetry: { isEnabled: true, functionId: 'chat-reply' }, system, messages, maxOutputTokens: 1200, tools, stopWhen: stepCountIs(6) });
    answer = res.text.trim() || 'I don\u2019t have an answer for that.';
    const usage = res.totalUsage ?? res.usage;
    toolsUsed = res.steps.flatMap((st) => st.toolCalls.map((c) => c.toolName));
    const seen = new Set<string>();
    sources = res.sources.flatMap((x) => (x.sourceType === 'url' && !seen.has(x.url) && seen.add(x.url) ? [{ url: x.url, title: x.title ?? new URL(x.url).hostname }] : [])).slice(0, 6);
    const searches = toolsUsed.filter((n) => n === 'webSearch').length;
    const cost = (costOf('skill', usage) ?? 0) + searches * WEB_SEARCH_COST;
    await db.insert(t.events).values({ type: 'chat_reply', data: { chatId, personaId, inputTokens: usage.inputTokens ?? null, outputTokens: usage.outputTokens ?? null, cost, tools: toolsUsed, searches, sources: sources.length } });
    for (const c of changes) await db.insert(t.events).values({ type: c.kind === 'saved' ? 'memory_remember' : 'memory_forget', data: { personaId, chatId, store: memory().kind, text: c.text } });
  } catch (e) {
    answer = `I couldn\u2019t answer that: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`;
  }
  const [m] = await db.insert(t.chatMessages).values({ chatId, personaId, kind: 'assistant', payload: { text: answer, remembered: remembered.map((r) => r.text), ...(sources.length ? { sources } : {}), ...(changes.length ? { memory: changes } : {}) } }).returning();
  // A turn that saved or deleted memories on purpose isn't also sent for extraction: "forget X" must not bring X back.
  if (toolsUsed.some((n) => n === 'remember' || n === 'forget' || n === 'recall')) return m;
  // Save the turn to memory after the answer is shown (Mem0 extracts what's worth keeping).
  const save = async () => {
    await safely('add', () => memory().add(personaId, [{ role: 'user', content: asked0 }, { role: 'assistant', content: answer }], { chatId, kind: 'chat' }), undefined, logErr);
    await db.insert(t.events).values({ type: 'memory_add', data: { personaId, chatId, store: memory().kind, kind: 'chat' } });
  };
  if (o.defer) o.defer(save); else await save();
  return m;
}
