// Free-text replies in chat. The chat's cards are turned into plain text so the model sees what the person sees:
// the document, the inputs check, the findings with their final statuses, the wrap-up, the draft.
import { and, asc, eq, sql } from 'drizzle-orm';
import { generateText, stepCountIs, type LanguageModel, type ModelMessage } from 'ai';
import type { Db } from '@/db/client';
import * as t from '@/db/schema';
import { costOf, llmMode, liveModel, mockModel } from '@/lib/ai/models';
import { readOnlyTools } from '@/lib/ai/tools';
import { memory, safely, type Remembered } from '@/lib/ai/memory';
import { assistantSystem } from '@/lib/ai/prompts';
import { DAYS } from '@/lib/session';
import { composerData } from '@/lib/queries';
import { CANNED } from '@/lib/skills/fixtures';
import type { Finding } from '@/lib/runner/types';
import type { ReviewPayload, WrapItem } from './service';

type Row = typeof t.chatMessages.$inferSelect;
const LABEL: Record<string, string> = { fine: 'Fine', amber: 'Amber', red: 'Red', escalate: 'Escalate', couldnt: 'Couldn\u2019t check' };

/** One card as the text the model reads. */
function cardText(m: Row, docs: Map<string, { fileName: string; who: string }>): string | null {
  const p = m.payload as Record<string, unknown>;
  switch (m.kind) {
    case 'steps': return `[Steps] ${(p.items as string[]).join('; ')}`;
    case 'wfstart': return `[Workflow started: Vendor invoices] Asked which invoice to run.${p.picked ? ` Picked ${docs.get(p.picked as string)?.fileName}.` : ' None picked yet.'}`;
    case 'inputs': return `[Inputs check] ${(p.rows as [string, string, boolean, string][]).map(([n, , ok, note]) => `${n}: ${ok ? 'found' : 'missing'} (${note})`).join('; ')}. ${p.note}`;
    case 'form': return `[Questions before the check] Billed entity: ${p.entity}. Purchase order: ${p.po}. Vendor type: ${p.vendorKind}. ${p.done ? 'Answered.' : 'Not answered yet.'}`;
    case 'review': {
      const r = p as unknown as ReviewPayload;
      const lines = r.findings.map((f: Finding) => {
        const st = r.edits[f.check] ?? f.status;
        return `- ${f.name ?? f.check}: ${LABEL[st]}${r.edits[f.check] ? ` (changed by the person from ${LABEL[f.status]})` : ''}${r.flags[f.check] ? ` (flagged: ${r.flags[f.check]})` : ''}. ${f.note}${f.quote ? ` [line ${f.line}: "${f.quote}"]` : ''}`;
      });
      return `[Review: Check a vendor invoice v1.${r.version} on ${docs.get(r.docId)?.who} invoice. ${r.accepted ? 'Accepted by the person.' : 'Not accepted yet.'}${r.pinned ? ' Pinned as a keeper.' : ''}]\n${lines.join('\n')}`;
    }
    case 'wrap': return `[What Tend took from the chat] ${(p.items as WrapItem[]).map((i) => `${i.k}: ${i.t}${i.res ? ` (${i.res})` : ''}`).join(' | ')}`;
    case 'draft': return `[Draft email to ${p.who}, not sent]\n${p.body}`;
    case 'canned': { const k = CANNED[p.key as string]; return k ? `[${k.title}${p.ok ? ', accepted' : ''}]\n${k.body}` : null; }
    case 'how': return '[Listed skills for vendor invoices: Check a vendor invoice, Email the vendor, Match a vendor statement]';
    case 'wrongskill': return '[Said this is a credit note, not an invoice; Check a vendor invoice is the wrong skill. 9 of its 15 checks still apply. No credit-note skill yet.]';
    case 'note': return `[Note] ${p.text}`;
    default: return null;
  }
}

/** The chat as model messages: the person's words as user turns, everything Tend showed as assistant turns. */
export async function chatMessagesFor(db: Db, chatId: string): Promise<ModelMessage[]> {
  const rows = await db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId)).orderBy(asc(t.chatMessages.id));
  const docs = new Map((await db.select().from(t.documents)).map((d) => [d.id, d]));
  const out: ModelMessage[] = [];
  const push = (role: 'user' | 'assistant', text: string) => {
    const last = out[out.length - 1];
    if (last && last.role === role && typeof last.content === 'string') last.content += '\n\n' + text;
    else out.push({ role, content: text });
  };
  for (const m of rows) {
    const p = m.payload as Record<string, unknown>;
    if (m.kind === 'user') {
      const bits = [p.workflowId ? `(chose the workflow ${p.workflowId === 'nda' ? 'Vendor invoices' : p.workflowId})` : '', p.skillId ? `(chose the skill ${p.skillId})` : '', p.documentId ? `(attached ${docs.get(p.documentId as string)?.fileName})` : '', String(p.text ?? '')].filter(Boolean);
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
      return `${ctx.title}: ${n('fine')} checks fine, ${n('amber')} Amber, ${n('red')} Red. ${ctx.review.accepted ? 'You accepted the review.' : 'The review is waiting for you to accept it.'}${ctx.hasDraft ? ' The vendor email is drafted; send it from your email, then approve the invoice in Coupa.' : ctx.review.accepted ? ' Next: Email the vendor, then approve it in Coupa.' : ''}`;
    }
    if (ctx.workflowStarted) return 'You started Vendor invoices, but there are no new invoices in the AP inbox to run it on. Attach an invoice with + and I\u2019ll gather the inputs, check it and draft the vendor email if anything needs fixing.';
    return 'Nothing has run in this chat yet. Attach a document with +, or type @ to run a workflow or use a skill.';
  }
  return 'I can explain the checks, summarise where this stands, or tell you which workflow fits. To run work, type @ for a workflow or skill, or press + to attach a document.';
}

/** Answer the person's last message, if it's still waiting for a reply. Safe to call twice: only one call answers. */
export async function replyToChat(db: Db, personaId: string, chatId: string, o: { model?: LanguageModel; defer?: (f: () => Promise<unknown>) => void } = {}) {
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
  const logErr = (msg: string) => db.insert(t.events).values({ type: 'memory_error', data: { personaId, chatId, msg } });
  const t0 = Date.now();
  const remembered: Remembered[] = await safely('search', () => memory().search(personaId, asked0, 5), [], logErr);
  await db.insert(t.events).values({ type: 'memory_search', data: { personaId, chatId, store: memory().kind, found: remembered.length, ms: Date.now() - t0, memories: remembered.map((m) => m.text) } });
  const system = assistantSystem({ person: { name: persona.name, role: persona.role, team: persona.team }, facts, workflows: cd.workflows, skills: cd.skills, today: DAYS[state?.day ?? 0], remembered: remembered.map((m) => m.text) });
  const messages = await chatMessagesFor(db, chatId);
  if (chat?.documentId) {
    const [d] = await db.select().from(t.documents).where(eq(t.documents.id, chat.documentId));
    if (d) messages.unshift({ role: 'user', content: `(The document in this chat, ${d.fileName}:)\n${d.lines.map(([n, h, x]) => `Line ${n}. ${h}: ${x}`).join('\n')}` }, { role: 'assistant', content: 'Noted.' });
  }
  const rows = await db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, chatId));
  const review = rows.filter((r) => r.kind === 'review').pop()?.payload as unknown as ReviewPayload | undefined;
  const text = String((asked.payload as { text?: string }).text ?? '');
  const model = o.model ?? (llmMode() === 'live' ? liveModel('skill') : mockModel(mockReply(text, { title: chat?.title ?? 'This chat', review, hasDraft: rows.some((r) => r.kind === 'draft'), workflowStarted: rows.some((r) => r.kind === 'wfstart') })));
  let answer: string;
  try {
    const res = await generateText({ model, telemetry: { isEnabled: true, functionId: 'chat-reply' }, system, messages, maxOutputTokens: 800, tools: readOnlyTools(db, personaId), stopWhen: stepCountIs(5) });
    answer = res.text.trim() || 'I don\u2019t have an answer for that.';
    const usage = res.totalUsage ?? res.usage;
    const toolsUsed = res.steps.flatMap((st) => st.toolCalls.map((c) => c.toolName));
    await db.insert(t.events).values({ type: 'chat_reply', data: { chatId, personaId, inputTokens: usage.inputTokens ?? null, outputTokens: usage.outputTokens ?? null, cost: costOf('skill', usage), tools: toolsUsed } });
  } catch (e) {
    answer = `I couldn\u2019t answer that: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`;
  }
  const [m] = await db.insert(t.chatMessages).values({ chatId, personaId, kind: 'assistant', payload: { text: answer, remembered: remembered.map((r) => r.text) } }).returning();
  // Save the turn to memory after the answer is shown (Mem0 extracts what's worth keeping).
  const save = async () => {
    await safely('add', () => memory().add(personaId, [{ role: 'user', content: asked0 }, { role: 'assistant', content: answer }], { chatId, kind: 'chat' }), undefined, logErr);
    await db.insert(t.events).values({ type: 'memory_add', data: { personaId, chatId, store: memory().kind, kind: 'chat' } });
  };
  if (o.defer) o.defer(save); else await save();
  return m;
}
