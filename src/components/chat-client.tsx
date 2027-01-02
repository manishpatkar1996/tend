'use client';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from './icon';
import { Composer, type ComposerData, type ComposerInput } from './composer';
import * as act from '@/app/chat-actions';
import type { Finding, FindingStatus } from '@/lib/runner/types';
import type { ReviewPayload, WrapItem } from '@/lib/chat/service';
import { CANNED } from '@/lib/skills/fixtures';
import { announceAdded, reviewCounts } from '@/lib/chat/announce';
import { draftShown } from '@/lib/chat/draft-shown';
import { money } from '@/lib/format';
import { RUN_FEEDBACK_QUESTION } from '@/lib/stats';
import { wfPath, skillPath } from '@/lib/slugs';
import { useReplyStream, LiveReply, RichText, Suggestions, suggestionsFor, CopyButton } from './chat-stream';

const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

export type ChatMsg = { id: number; kind: string; payload: Record<string, unknown>; fresh: boolean };
export type DocInfo = { id: string; fileName: string; who: string; title: string; kind: string; lines: [number, string, string][]; couldnt: string[] };
export type SkillInfo = { name: string; version: number; cleared: string };
type Ctx = { wfNames: Record<string, string>; drafted: boolean; latestReview: number; hasRun: boolean; chatId: string; skills: Record<string, SkillInfo>; docs: Record<string, DocInfo>; pickable: string[]; openDoc: (docId: string, line: number | null) => void; note: (t: string) => void; docId: string | null; lastAssistant: number | null; send: (text: string) => void; busy: boolean; suggestions: string[] };

const vs = (n: number) => `v1.${n}`;
const LABEL: Record<string, string> = { fine: 'Matched', amber: 'Explained', red: 'Open', escalate: 'Escalate', couldnt: 'Couldn\u2019t check' };
const CLS: Record<string, string> = { fine: 'fine', amber: 'amber', red: 'red', escalate: 'esc', couldnt: 'amber' };
const STAGES = ['Inputs', 'Match', 'Your review', 'Custodian query', 'Done'];

/** Start a new chat from a composer (Home, New chat). */
export function StartComposer({ data, placeholder, down, initial }: { data: ComposerData; placeholder?: string; down?: boolean; initial?: ComposerInput }) {
  return <Composer data={data} placeholder={placeholder} down={down} initial={initial} onSend={(i) => act.startChatAction(i)} />;
}

/** A Home task's button: opens its chat. */
export function TaskButton({ taskId, label, primary }: { taskId: string; label: string; primary?: boolean }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  return (
    <span className="taskbtn" style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
      <button className={'btn' + (primary ? ' pri' : '')} disabled={pending} onClick={() => start(async () => { const r = await act.openTaskAction(taskId); if (r) setNote(r); })}>{pending ? 'Opening\u2026' : label}</button>
      {note && <span className="desc" role="status" style={{ fontSize: 12, maxWidth: 220, textAlign: 'right' }}>{note}</span>}
    </span>
  );
}

/** Cards in the "Pick up today's work" list on the empty chat. */
export function TaskRowButton({ taskId, children, highlight }: { taskId: string; children: React.ReactNode; highlight?: boolean }) {
  const [pending, start] = useTransition();
  return <button className={'ecrow' + (highlight ? ' hl' : '')} disabled={pending} style={pending ? { opacity: 0.6 } : undefined} onClick={() => start(async () => { await act.openTaskAction(taskId); })}>{children}</button>;
}

export function RunWorkflowCard({ id, name, steps }: { id: string; name: string; steps: string[] }) {
  const [pending, start] = useTransition();
  return <button className="runcard" disabled={pending} onClick={() => start(async () => { await act.startChatAction({ workflowId: id }); })}><span className="wfic sm"><Icon name="flow" /></span><span><b>{name}</b><small>{steps.join(', then ')}</small></span></button>;
}

export function StartChip({ input, icon, children }: { input: ComposerInput; icon: string; children: React.ReactNode }) {
  const [pending, start] = useTransition();
  return <button className="chip" disabled={pending} onClick={() => start(async () => { await act.startChatAction(input); })}><Icon name={icon} /> {children}</button>;
}

const FOCUSABLE = 'a[href], button:not(:disabled), textarea:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])';
const shown = (el: HTMLElement) => el.getClientRects().length > 0;

/**
 * Most chat buttons disable themselves while they work, or give way to their result (Match the statement becomes the
 * review, Keep this right becomes Pinned, a wrap-up choice becomes its answer). The browser then drops keyboard focus to
 * the page, and a keyboard user starts again from the top. After each update of the chat, if focus fell that way, put it
 * back: on the same control if it's usable again, else on the next control after where it was, else in the message box.
 */
function useFocusKeeper(scroller: React.RefObject<HTMLDivElement | null>, msgs: ChatMsg[]) {
  const last = useRef<{ el: HTMLElement; box: Element | null } | null>(null);
  // Only for keyboard use: someone working with the mouse clicks where they want to go next.
  const keyboard = useRef(false);
  useEffect(() => {
    const onIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      if (scroller.current?.contains(el)) last.current = { el, box: el.closest('.msgs > *') };
      else if (el !== document.body) last.current = null;
    };
    const onKey = () => { keyboard.current = true; };
    const onPointer = () => { keyboard.current = false; };
    document.addEventListener('focusin', onIn);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onPointer, true); };
  }, [scroller]);
  useEffect(() => {
    const was = last.current;
    if (!was || !keyboard.current || (document.activeElement && document.activeElement !== document.body)) return;
    const { el, box } = was;
    if (el.isConnected && !el.matches(':disabled')) return void el.focus({ preventScroll: true });
    const all = [...(scroller.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(shown);
    const follows = (n: Node, x: Node) => !!(n.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
    const after = (n: Node) => all.find((x) => x !== n && !n.contains(x) && follows(n, x));
    const inBox = box ? all.filter((x) => box.contains(x)) : [];
    // Still there but disabled for good (Pinned, a Lantern step done): the next control in its card, else the one before
    // it (Pinned → Accept), else what follows. Gone: the rest of its card, then what follows.
    const next = el.isConnected ? inBox.find((x) => follows(el, x)) ?? inBox.filter((x) => follows(x, el)).at(-1) ?? after(el)
      : box?.isConnected ? inBox[0] ?? after(box) : undefined;
    (next ?? [...document.querySelectorAll<HTMLElement>('#composer-input')].find(shown))?.focus({ preventScroll: true });
  }, [msgs, scroller]);
}

/**
 * Cards the chat adds after a button press (the review, the saved answer, a draft, a Lantern that opens by itself) are
 * read out in one polite status line, since focus moves on to the next control and says nothing about them. Cards already
 * on the page when it opens aren't read, and a streamed answer isn't read twice. Returns the ref for that status line.
 */
function useAnnouncer(msgs: ChatMsg[], waiting: boolean, docs: Record<string, DocInfo>, skills: Record<string, SkillInfo>) {
  const out = useRef<HTMLParagraphElement>(null);
  const seen = useRef<Set<number> | null>(null);
  const wasWaiting = useRef(waiting);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = new Set(msgs.map((m) => m.id));
    const streamed = wasWaiting.current;
    wasWaiting.current = waiting;
    if (!before) return;
    const text = announceAdded(msgs.filter((m) => !before.has(m.id)), { who: (id) => docs[id]?.who, skill: (id) => skills[id]?.name, streamed });
    const el = out.current;
    if (!text || !el) return;
    // Empty it first, so the same words said twice in a row are still read.
    el.textContent = '';
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { el.textContent = text; }, 100);
  }, [msgs, waiting, docs, skills]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return out;
}

export function ChatView(props: { chat: { id: string; title: string; documentId?: string | null }; wf: { id: string; name: string } | null; skillId: string | null; msgs: ChatMsg[]; stage: number; skills: Record<string, SkillInfo>; docs: Record<string, DocInfo>; pickable: string[]; composer: ComposerData; wfNames: Record<string, string>; lead?: boolean }) {
  const { chat, wf, msgs, stage, skills } = props;
  const [doc, setDoc] = useState<{ id: string; line: number | null } | null>(null);
  // The source document opens on request (a quoted line in the review, a line link in a reply), so it works like Lantern:
  // focus goes to the cited line, and Close or Escape gives focus back to whatever opened it.
  const docOpener = useRef<HTMLElement | null>(null);
  const docRef = useRef<HTMLElement>(null);
  const openDoc = (id: string, line: number | null) => {
    const from = document.activeElement as HTMLElement | null;
    if (from && from !== document.body && !from.closest('.docpanel')) docOpener.current = from;
    setDoc({ id, line });
  };
  const closeDoc = () => {
    setDoc(null);
    const back = docOpener.current;
    docOpener.current = null;
    (back?.isConnected ? back : [...document.querySelectorAll<HTMLElement>('#composer-input')].find(shown))?.focus({ preventScroll: true });
  };
  // Scroll to the cited line and focus it once per opening, not on every update of the chat (a reply streaming in
  // used to pull the document back to that line while she was reading further down).
  useEffect(() => {
    const panel = docRef.current;
    if (!doc || !panel) return;
    const line = doc.line == null ? null : panel.querySelector<HTMLElement>(`#cl-${doc.line}`);
    line?.scrollIntoView({ block: 'center' });
    (line ?? panel.querySelector<HTMLElement>('.docbody'))?.focus({ preventScroll: true });
  }, [doc]);
  const [toast, setToast] = useState<string | null>(null);
  const [sentRaw, setSent] = useState<{ text: string; after: number } | null>(null);
  const [atEnd, setAtEnd] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const sent = sentRaw && msgs.length <= sentRaw.after ? sentRaw : null;
  const last = msgs[msgs.length - 1];
  const waitingId = last?.kind === 'user' && last.payload.awaitingReply === true ? last.id : null;
  const { live, stop, clear, retry } = useReplyStream(chat.id, waitingId);
  const router = useRouter();
  // The streamed answer gives way to the saved one once the page has it.
  useEffect(() => { if (live?.done && last?.kind !== 'user') clear(); }, [live?.done, last?.kind, last?.id, clear]);
  // The message you sent shows at once; the saved copy replaces it when it arrives.
  const onScroll = () => { const el = scroller.current; if (el) setAtEnd(el.scrollHeight - el.scrollTop - el.clientHeight < 80); };
  const toEnd = (smooth = false) => end.current?.scrollIntoView({ block: 'end', behavior: smooth ? 'smooth' : 'auto' });
  useEffect(() => { if (atEnd) toEnd(); }, [msgs.length, live?.text.length, live?.steps.length, sent]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { toEnd(); }, []);
  useFocusKeeper(scroller, msgs);
  const said = useAnnouncer(msgs, !!waitingId, props.docs, skills);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 3500); return () => clearTimeout(h); }, [toast]);
  const send = (i: ComposerInput) => { if (i.text) setSent({ text: i.text, after: msgs.length }); setAtEnd(true); return act.sendAction(chat.id, i); };
  const lastAssistant = [...msgs].reverse().find((m) => m.kind === 'assistant' && !m.payload.error)?.id ?? null;
  const reviewMsg = [...msgs].reverse().find((m) => m.kind === 'review');
  const busy = !!waitingId || !!sent || (!!live && !live.done);
  // The message box holds a new message only while an answer is still being written. Once the stream is done the
  // answer is saved, so a message sent before the page catches up still lands after it.
  const answering = !!waitingId && !live?.done;
  const docId = chat.documentId ?? null;
  const lastTextMsg = [...msgs].reverse().find((m) => m.kind === 'assistant' || m.kind === 'user');
  const rp = reviewMsg?.payload as ReviewPayload | undefined;
  const lineStatus = rp ? rp.findings.map((f) => rp.edits[f.check] ?? f.status) : [];
  const suggestions = lastTextMsg?.kind === 'assistant' && !busy ? suggestionsFor({ hasReview: !!reviewMsg, accepted: !!rp?.accepted, drafted: draftShown(msgs), hasDoc: !!docId, docKind: docId ? props.docs[docId]?.kind : undefined, answered: msgs.some((x) => x.kind === 'canned'), running: msgs.some((x) => x.kind === 'inputs'), asking: msgs.some((x) => x.kind === 'form' && !x.payload.done), lead: props.lead, lastAnswer: String(lastTextMsg.payload.text ?? ''), asked: msgs.flatMap((x) => (x.kind === 'user' && x.payload.text ? [String(x.payload.text)] : [])), ...(rp ? { open: lineStatus.filter((x) => x === 'red').length, explained: lineStatus.filter((x) => x === 'amber' || x === 'couldnt').length } : {}) }) : [];
  // A workflow picked with @ or a Run button shows by name, never its id.
  const ctx: Ctx = { wfNames: props.wfNames, drafted: draftShown(msgs), latestReview: reviewMsg?.id ?? 0, hasRun: msgs.some((x) => x.kind === 'review'), chatId: chat.id, skills, docs: props.docs, pickable: props.pickable, openDoc, note: setToast, docId, lastAssistant, send: (text) => { void send({ text }); }, busy, suggestions };
  const s = props.skillId ? skills[props.skillId] : null;
  const d = doc ? props.docs[doc.id] : null;
  return (
    <>
      <div className="chathead"><h1>{chat.title}</h1>
        {wf ? (chat.title !== wf.name && <Link className="wfchip" href={wfPath(wf.id)}><Icon name="flow" /> {wf.name}</Link>) : s && <span className="skillchip"><Icon name="leaf" /> {s.name} {vs(s.version)}</span>}
        {stage >= 0 && <span className="stages" aria-label="Progress">{STAGES.map((t, i) => <span key={t} className={'stg' + (i < stage ? ' done' : i === stage ? ' on' : '')}>{t}</span>)}</span>}
        <LanternButton chatId={chat.id} msgs={msgs} />
      </div>
      <div className="scrollarea" ref={scroller} onScroll={onScroll}><div className="msgs">
        {msgs.map((m) => <Msg key={m.id} m={m} ctx={ctx} />)}
        {sent && <div className="u pending" aria-label="Sending"><span>{sent.text}</span></div>}
        {(live || (waitingId && !live)) && <LiveReply live={live ?? { status: 'Reading the chat', steps: [], text: '', done: false, error: null }} onStop={stop} onRetry={waitingId ? retry : undefined} onCheck={() => router.refresh()} openLine={docId ? (n) => openDoc(docId, n) : undefined} />}
        {!live && sent && !waitingId && <div className="a live"><div className="livesteps"><span className="livestep now"><span className="pulse" aria-hidden="true" /> <span className="shimmer">Sending</span></span></div></div>}
        <div ref={end} />
      </div></div>
      <div className="composerdock">{!atEnd && <button className="jumpend" onClick={() => { setAtEnd(true); toEnd(true); }}><Icon name="down" /> Latest</button>}<Composer data={props.composer} placeholder="Reply, correct anything above, or type @ for a workflow or skill" onSend={send} busy={answering} /></div>
      {d && (
        <aside className="docpanel float" aria-label="Document" ref={docRef} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeDoc(); } }}>
          <div className="dochead"><Icon name="file" /> <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.fileName}</span><button className="iconbtn" aria-label="Close document" onClick={closeDoc}><Icon name="x" /></button></div>
          {/* Focusable so the statement scrolls from the keyboard too; the cited line takes focus when it opens. */}
          <div className="docbody" tabIndex={0} role="region" aria-label={d.title}><h2>{d.title}</h2>
            {d.lines.map(([n, h, text]) => <div key={n} id={`cl-${n}`} className={'clause' + (doc?.line === n ? ' hl' : '')} {...(doc?.line === n ? { tabIndex: -1, 'aria-current': true } : {})}><b>{n}. {h}</b>{text}</div>)}
          </div>
        </aside>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
      <p className="sronly" role="status" ref={said} />
    </>
  );
}

function useAct() {
  const [pending, start] = useTransition();
  return { pending, run: (f: () => Promise<unknown>) => start(async () => { await f(); }) };
}

function Msg({ m, ctx }: { m: ChatMsg; ctx: Ctx }) {
  const p = m.payload as Record<string, never>;
  const { pending, run } = useAct();
  switch (m.kind) {
    case 'user': {
      const docId = p.documentId as string | null;
      return <div className="u">
        {p.workflowId && <span className="wfchip"><Icon name="flow" /> {ctx.wfNames[p.workflowId] ?? 'A workflow'}</span>}
        {p.skillId && ctx.skills[p.skillId] && <span className="skillchip"><Icon name="leaf" /> {ctx.skills[p.skillId].name}</span>}
        {docId && ctx.docs[docId] && <span className="filechip"><Icon name="file" /> {ctx.docs[docId].fileName}</span>}
        {p.text && <span>{p.text}</span>}
      </div>;
    }
    case 'assistant': {
      const sources = p.sources as { url: string; title: string }[] | undefined;
      const mem = p.memory as { kind: 'saved' | 'forgot'; text: string }[] | undefined;
      const tools = p.tools as string[] | undefined;
      const text = String(p.text ?? '');
      if (p.error) return <div className="a errreply" role="alert"><p><Icon name="alert" /> {text}</p><p className="desc">Nothing was changed. You can ask again.</p><button className="btn sm" disabled={pending} onClick={() => run(() => act.retryReplyAction(ctx.chatId, m.id))}>{pending ? 'Asking again\u2026' : 'Ask again'}</button></div>;
      const isLast = ctx.lastAssistant === m.id;
      return <div className={'a reply' + (m.fresh ? ' fresh' : '')}>
        {tools?.length ? <div className="usedtools">{tools.map((x) => <span key={x}><Icon name="check" /> {x}</span>)}</div> : null}
        <div className="rich"><RichText text={text} openLine={ctx.docId ? (n) => ctx.openDoc(ctx.docId!, n) : undefined} /></div>
        {p.stopped ? <p className="desc" style={{ fontSize: 12.5 }}>Stopped before the end.</p> : null}
        {mem?.length ? <div className="ui memchg">{mem.map((c, i) => <p key={i}><Icon name="mem" /> {c.kind === 'saved' ? 'Saved to memory' : 'Deleted from memory'}: {c.text}</p>)}<Link href="/access?tab=knows">See what Tend remembers</Link></div> : null}
        {sources?.length ? <div className="ui srcs"><b>Sources from the web</b>{sources.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noreferrer">{x.title}<small>{hostOf(x.url)}</small></a>)}</div> : null}
        <div className="msgacts"><CopyButton text={text} />{(p.remembered as string[] | undefined)?.length ? <span className="desc" title={(p.remembered as string[]).join('\n')}><Icon name="mem" /> Used {(p.remembered as string[]).length} memor{(p.remembered as string[]).length === 1 ? 'y' : 'ies'}</span> : null}</div>
        {isLast && <Suggestions items={ctx.suggestions} onPick={ctx.send} disabled={ctx.busy} />}
      </div>;
    }
    case 'note': return <p className="note">{p.text}</p>;
    case 'steps': return <div className="steps">{(p.items as string[]).map((t, i) => <div key={i}><Icon name="check" /> {t.startsWith('Using ') ? <span className="skillchip"><Icon name="leaf" /> {t.replace('Using ', '')}</span> : t}</div>)}</div>;
    case 'wfstart': {
      const picked = p.picked as string | undefined;
      return <div className="a"><p>Running <b>Daily cash breaks</b>: gather the inputs, match and explain the breaks, your review, then a query to the custodian for anything still open. Which statement?</p>
        {picked ? <p className="note" style={{ marginTop: 8 }}>Picked {ctx.docs[picked]?.fileName}</p>
          : ctx.pickable.length ? <div className="howlist">{ctx.pickable.map((k) => <button key={k} className="howitem" disabled={pending} onClick={() => run(() => act.pickInvoiceAction(ctx.chatId, m.id, k))}><span className="ic av" style={{ borderRadius: 8 }}><Icon name="file" /></span><span><b>{ctx.docs[k].fileName}</b><span className="desc">{ctx.docs[k].who}. From the custodian statements inbox</span></span></button>)}</div>
          : <p style={{ marginTop: 8 }}>No new statements in the custodian inbox.</p>}
        {!picked && <p className="note" style={{ marginTop: 8 }}>Or attach another statement with +.</p>}
      </div>;
    }
    case 'inputs': return <div className="inputscheck"><b>Checking the inputs</b>
      {(p.rows as [string, string, boolean, string][]).map(([n, fmt, ok, note]) => <div key={n} className={'icrow' + (ok ? '' : ' miss')}><span className="ick">{ok ? <Icon name="check" /> : '!'}</span><span><b>{n}</b> <small>{fmt}</small></span><span className="desc">{note}</span></div>)}
      <p className="note" style={{ marginTop: 6 }}>{p.note}</p></div>;
    case 'form': {
      const done = !!p.done;
      return <div className="a" data-form={m.id}><p>{done ? 'Thanks. Matching it now.' : 'Two quick questions before I match it:'}</p>
        <div className="formcard" style={{ marginTop: 10 }}>
          {!p.known ? <label>Which fund is this statement for?<select disabled={done} defaultValue={p.entity}><option>{p.entity}</option><option>Fund B</option><option>Fund C</option></select></label> : <p className="note">Fund, from what Tend knows: {p.entity}</p>}
          <label>{p.coupa ? 'Ledger account, found in the fund ledger' : 'Which ledger account?'}<select disabled={done}><option>{p.po ?? 'No account on the statement'}</option><option>Another account</option></select></label>
          <label>Counterparty type<select disabled={done}><option>{p.vendorKind ?? 'Not sure'}</option><option>Other</option></select></label>
          {!done && <div><button className="btn pri" disabled={pending} onClick={() => run(() => act.submitFormAction(ctx.chatId, m.id))}>{pending ? 'Matching\u2026' : 'Match the statement'}</button></div>}
        </div></div>;
    }
    case 'review': return <Review m={m} ctx={ctx} />;
    case 'offer': return <Offer m={m} ctx={ctx} />;
    case 'esc': return <div className="esccard"><b>Routed to Treasury</b><span>Halden&rsquo;s wire used settlement instructions that aren&rsquo;t on our list. Treasury will confirm them by call-back, using the number already on file, before anything settles. Nothing was paid or sent; this is a handoff card.</span></div>;
    case 'wrap': return <Wrap m={m} ctx={ctx} />;
    case 'feedback': return <Feedback m={m} ctx={ctx} />;
    case 'lantern': return <Lantern m={m} ctx={ctx} />;
    case 'draft': return <div className="a"><p className="ui" style={{ color: 'var(--muted)', marginBottom: 8 }}>Draft query to {p.who}{p.short ? ', using your preferences' : ''}. Not sent.</p>
      <div className="formcard" style={{ fontFamily: 'var(--serif)', fontSize: 16, whiteSpace: 'pre-line' }}>{p.body}</div>
      <div className="racts" style={{ marginTop: 10 }}><button className="btn" onClick={() => { navigator.clipboard?.writeText(String(p.body)); ctx.note('Copied. Paste it into your email.'); }}><Icon name="copy" /> Copy the draft</button></div>
      <p className="guide" style={{ marginTop: 10 }}><Icon name="check" /> Statement matched for {p.who}. Edit the draft, then send it from your email. Clear the breaks in the ledger.</p></div>;
    case 'canned': {
      const k = CANNED[p.key as string] ?? CANNED.summarize;
      return <div className="a" data-answer={m.id}>
        <div className="formcard" style={{ fontFamily: 'var(--serif)', fontSize: 16, whiteSpace: 'pre-line' }}><b style={{ fontFamily: 'var(--sans)', fontSize: 14 }}>{k.title}</b>{'\n'}{k.body}</div>
        <div className="racts" style={{ fontFamily: 'var(--sans)', marginTop: 10 }}>
          {p.ok ? <span className="pill"><Icon name="check" /> Accepted</span> : p.wrong ? <span className="pill">Noted as not right</span> : <><button className="btn pri" disabled={pending} onClick={() => run(() => act.acceptCannedAction(ctx.chatId, m.id))}>Accept</button><button className="btn" disabled={pending} onClick={() => run(async () => { await act.rejectCannedAction(ctx.chatId, m.id); ctx.note('Noted as not right. Tonight\u2019s run will look at it.'); })}>Not right</button></>}
          {k.next && <button className="btn" disabled={pending} onClick={() => run(() => act.cannedNextAction(ctx.chatId, k.next![1]))}>Next: {k.next[0]}</button>}
        </div>
        <p className="note" style={{ marginTop: 6 }}>Sample answer: only the Northbridge and Halden statements and the corporate action run end to end.</p></div>;
    }
    case 'how': {
      const items: [string, string][] = [['nda', 'Mike used it on 12 statements last week'], ['reply', 'Writes the query to the custodian from your match'], ['markup', 'For daily position files']];
      return <div className="a"><p>For cash breaks, three skills fit. Each is cleared for this kind of work:</p>
        <div className="howlist">{items.filter(([id]) => ctx.skills[id]).map(([id, ex]) => <Link key={id} className="howitem" href={skillPath(id)}><span className="ic av" style={{ borderRadius: 8 }}><Icon name="leaf" /></span><span><b>{ctx.skills[id].name}</b><span className="desc">{ex}</span><br /><span className="badge" style={{ marginTop: 6 }}><Icon name="shield" /> {ctx.skills[id].cleared}</span></span></Link>)}</div>
        <p style={{ marginTop: 12 }}>To start, press + and attach the statement, or type @ to pick one of these.</p></div>;
    }
    case 'wrongskill': return <div className="a"><p>This is a corporate action, not a cash statement. Match and explain cash breaks isn&rsquo;t meant for it: it would look for cash, and it wouldn&rsquo;t check the position before and after the split.</p>
      <p style={{ marginTop: 10 }}>Some of its checks still apply, including duplicates and the account. There&rsquo;s no corporate action skill yet; people in Operations have asked about these breaks 6 times this week.</p>
      {/* Forked since from New skill (Lantern's link, Workflows, Home): no second fork, match it here. */}
      {!p.done && ctx.skills.license && <p style={{ marginTop: 10 }}>Since then, {ctx.skills.license.name} v1.{ctx.skills.license.version} has been forked, and it does this step in your Corporate action breaks workflow.</p>}
      {!p.done && !ctx.hasRun && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>{ctx.skills.license
        ? <button className="btn pri" disabled={pending} onClick={() => run(() => act.checkCreditNoteAction(ctx.chatId))}>{pending ? 'Matching\u2026' : 'Match the corporate action with it'}</button>
        : <button className="btn pri" disabled={pending} onClick={() => run(() => act.forkAction(ctx.chatId, m.id))}>{pending ? 'Forking\u2026' : 'Fork Match and explain cash breaks into a corporate action skill'}</button>}</div>}</div>;
    case 'forked': return <div className="offer"><div><b>Match corporate action breaks v1.1 now does step 2, Match the corporate action, in your Corporate action breaks workflow.</b> It keeps the cash checks that apply and adds the event, the position before and after, and cash in lieu. It&rsquo;s marked &ldquo;not yet checked&rdquo; until it has 3 accepted answers.</div>
      <div className="acts">{!ctx.hasRun && <button className="btn pri" disabled={pending} onClick={() => run(() => act.checkCreditNoteAction(ctx.chatId))}>{pending ? 'Matching\u2026' : 'Match the corporate action with it'}</button>}<Link className="btn" href={skillPath('license')}>Open the skill</Link></div></div>;
    default: return null;
  }
}

/** A small menu under a button: it opens with focus on a choice (the current one, if marked), the arrow keys move,
 * Escape closes it and gives focus back to the button, Tab closes it and moves on. */
function MenuList({ label, onClose, style, children }: { label: string; onClose: (refocus: boolean) => void; style?: React.CSSProperties; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    // A menu opened on a line near the bottom of the chat would run under the message box: bring all of it into view.
    el?.scrollIntoView({ block: 'nearest' });
    (el?.querySelector<HTMLElement>('[aria-checked="true"]') ?? el?.querySelector<HTMLElement>('[role^="menuitem"]'))?.focus({ preventScroll: true });
  }, []);
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i < 0 ? items.length - 1 : i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); }
    else if (e.key === 'Tab') onClose(false);
  };
  return <div className="menu" role="menu" aria-label={label} ref={ref} style={style} onKeyDown={onKey}><div className="mh" aria-hidden="true">{label}</div>{children}</div>;
}

function Review({ m, ctx }: { m: ChatMsg; ctx: Ctx }) {
  const p = m.payload as unknown as ReviewPayload;
  const [menu, setMenu] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // Closing a menu by choosing or with Escape puts focus back on the button that opened it, at once: a key pressed
  // straight after Escape (A to accept) must land in the review, not on the page.
  const closeMenu = (refocus: boolean) => {
    if (refocus && menu) root.current?.querySelector<HTMLElement>(`[data-menu="${menu}"]`)?.focus({ preventScroll: true });
    setMenu(null);
  };
  const { pending, run } = useAct();
  const doc = ctx.docs[p.docId];
  const status = (f: Finding) => (p.edits[f.check] ?? f.status) as FindingStatus;
  const counts = reviewCounts(p.findings, p.edits);
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.menu')) setMenu(null); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu]);
  const edited = Object.keys(p.edits).length > 0;
  const flagged = Object.keys(p.flags).length > 0;
  // Accept replaces its button with a pill, which would drop keyboard focus to the page: once the accepted review and
  // its wrap-up are on screen (the same render), focus moves on to the next step.
  const focusNext = useRef(false);
  const accept = () => { focusNext.current = true; run(() => act.acceptAction(ctx.chatId, m.id)); };
  useEffect(() => {
    if (!p.accepted || !focusNext.current) return;
    focusNext.current = false;
    document.querySelector<HTMLElement>('.wrapcard .wnext button, .wrapcard button')?.focus({ preventScroll: true });
  }, [p.accepted]);
  // Keyboard review, with focus in the review: J and K move between lines, E changes a line's status, F flags it, A accepts.
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (p.accepted || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target as HTMLElement;
    if (el.closest('.menu') || el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('.rrow')];
    const at = rows.findIndex((r) => r.contains(el));
    const k = e.key.toLowerCase();
    if (k === 'j' || k === 'k') {
      e.preventDefault();
      const n = at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + (k === 'j' ? 1 : -1)));
      rows[n]?.querySelector<HTMLElement>('.st')?.focus();
    } else if (k === 'e' && at >= 0) { e.preventDefault(); setMenu('st-' + at); }
    else if (k === 'f' && at >= 0) { e.preventDefault(); setMenu('fl-' + at); }
    else if (k === 'a' && !pending) { e.preventDefault(); accept(); }
  };
  // J with nothing focused starts the keyboard review on the latest review's first line.
  useEffect(() => {
    if (p.accepted) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'j' || e.metaKey || e.ctrlKey || e.altKey || document.activeElement !== document.body) return;
      const last = [...document.querySelectorAll('.msgs .review')].at(-1);
      if (last !== root.current) return;
      e.preventDefault();
      root.current?.querySelector<HTMLElement>('.rrow .st')?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [p.accepted]);
  return (
    <div className="review" ref={root} style={pending ? { opacity: 0.8 } : undefined} onKeyDown={keys}>
      <div className="rhead"><h2>{doc?.who} {p.skillId === 'license' ? 'corporate action' : 'statement'}{p.rerun ? ', re-run' : ''}</h2>
        <span className="skillchip"><Icon name="leaf" /> {ctx.skills[p.skillId ?? 'nda']?.name ?? 'Match and explain cash breaks'} {vs(p.version)}</span>
        <span className="count"><b>{counts.fine}</b> matched, <b style={{ color: 'var(--amber)' }}>{counts.amber}</b> explained, <b style={{ color: 'var(--red)' }}>{counts.red}</b> open{counts.escalate ? <>, <b style={{ color: 'var(--blue)' }}>{counts.escalate}</b> escalated</> : null}</span></div>
      {p.findings.map((f, i) => {
        const st = status(f);
        const isEdited = !!p.edits[f.check];
        const flag = p.flags[f.check];
        return (
          <div className={'rrow' + (m.fresh ? ' rowin' : '')} style={m.fresh ? { animationDelay: `${i * 70}ms` } : undefined} key={f.check} data-check={f.check}>
            <div className="name">{f.name ?? f.check}{isEdited && <span className="edited">edited</span>}</div>
            <div className="status">
              <button className={'st ' + CLS[st]} aria-label={`Status ${LABEL[st]}, change`} aria-haspopup="menu" aria-expanded={menu === 'st-' + i} data-menu={'st-' + i} disabled={p.accepted} onClick={() => setMenu(menu === 'st-' + i ? null : 'st-' + i)}>{LABEL[st]}</button>
              {menu === 'st-' + i && <MenuList label="Change to" onClose={closeMenu}>{(['fine', 'amber', 'red', 'escalate'] as FindingStatus[]).map((x) => <button key={x} role="menuitemradio" aria-checked={x === st} onClick={() => { closeMenu(true); if (x !== st) run(() => act.setStatusAction(ctx.chatId, m.id, f.check, x)); }}>{LABEL[x]}</button>)}</MenuList>}
            </div>
            <div className="note">{f.note}
              {f.quote && <button className="quote" onClick={() => ctx.openDoc(p.docId, f.line)}><span className="cl">Line {f.line}</span>&ldquo;{f.quote}&rdquo;{f.quoteOk === false && <span className="edited" style={{ marginLeft: 6 }}>not found on that line</span>}</button>}
              {(isEdited || flag) && !p.accepted && <span className="noted">Noted{flag ? ': ' + flag.toLowerCase() : ''}. I&rsquo;ll suggest what to do with it when you accept.</span>}
            </div>
            <div style={{ position: 'relative' }}>
              <button className={'flagbtn' + (flag ? ' on' : '')} aria-label="Not right" title={flag || 'Not right'} aria-haspopup="menu" aria-expanded={menu === 'fl-' + i} data-menu={'fl-' + i} disabled={p.accepted} onClick={() => setMenu(menu === 'fl-' + i ? null : 'fl-' + i)}><Icon name="flag" /></button>
              {menu === 'fl-' + i && <MenuList label="Not right because" onClose={closeMenu} style={{ left: 'auto', right: 0 }}>{['Missed something', 'Wrong rule', 'Wrong source', 'Should have escalated'].map((x) => <button key={x} role="menuitem" onClick={() => { closeMenu(true); run(async () => { const n = await act.flagAction(ctx.chatId, m.id, f.check, x); ctx.note(n ?? 'Noted. I\u2019ll suggest what to do with it when you accept.'); }); }}>{x}</button>)}</MenuList>}
            </div>
          </div>
        );
      })}
      {doc && doc.couldnt.length > 0 && <div className="couldnt"><b>Couldn&rsquo;t check</b>{doc.couldnt.map((x) => <span key={x}>{x}</span>)}</div>}
      <div className="rfoot">
        {p.accepted ? <span className="pill"><Icon name="check" /> Accepted</span> : <button className="btn pri" disabled={pending} onClick={accept}>Accept</button>}
        <button className="btn" disabled={pending || p.pinned} onClick={() => run(() => act.pinAction(ctx.chatId, m.id))}>{p.pinned ? 'Pinned' : 'Keep this right'}</button>
        {p.tokens ? <span className="meta" title="Model tokens and list-price cost for this check">{p.tokens.toLocaleString()} tokens, {money(p.cost ?? 0)}</span> : null}
        <span className="meta">{p.accepted ? (p.findings.every((f) => f.quoteOk !== false) ? 'Every quote matched the statement.' : 'Some quotes didn\u2019t match the statement.') : edited || flagged ? 'Accept when the rest looks right.' : 'Check the open and explained lines. Tap a status to change it, or flag a line, then Accept.'}</span>
      </div>
      {!p.accepted && <p className="keys desc"><kbd>J</kbd> <kbd>K</kbd> to move between lines, <kbd>E</kbd> to change a status, <kbd>F</kbd> to flag, <kbd>A</kbd> to accept</p>}
    </div>
  );
}

const REASONS = ['Wrong answer', 'Missing input', 'Too slow', 'Wrong skill', 'Other'];
/** Feedback on every run she touched: Yes, Partly, No; reasons for the last two. */
function Feedback({ m, ctx }: { m: ChatMsg; ctx: Ctx }) {
  const p = m.payload as { done?: boolean; answer?: string; reasons?: string[] };
  const { pending, run } = useAct();
  const [ans, setAns] = useState<'yes' | 'partly' | 'no' | null>(null);
  const [why, setWhy] = useState<string[]>([]);
  if (p.done) return <div className="fbbar done" role="status"><Icon name="check" /> Thanks. {p.answer === 'yes' ? 'Noted that this run went well.' : `Noted: ${(p.reasons ?? []).join(', ').toLowerCase() || 'not right'}. Tend tells you when it\u2019s fixed.`}</div>;
  return (
    <div className="fbbar" aria-label="Feedback on this run" role="group">
      <span>{RUN_FEEDBACK_QUESTION}</span>
      {(['yes', 'partly', 'no'] as const).map((a) => <button key={a} className={'btn sm' + (ans === a ? ' pri' : '')} disabled={pending} onClick={() => (a === 'yes' ? run(() => act.feedbackAction(ctx.chatId, m.id, 'yes', [])) : setAns(a))}>{a === 'yes' ? 'Yes' : a === 'partly' ? 'Partly' : 'No'}</button>)}
      {ans && ans !== 'yes' && (
        <div className="fbwhy">
          {REASONS.map((r) => <button key={r} className={'chipbtn' + (why.includes(r) ? ' on' : '')} aria-pressed={why.includes(r)} onClick={() => setWhy(why.includes(r) ? why.filter((x) => x !== r) : [...why, r])}>{r}</button>)}
          <button className="btn sm pri" disabled={pending || !why.length} onClick={() => run(() => act.feedbackAction(ctx.chatId, m.id, ans, why))}>Send feedback</button>
        </div>
      )}
    </div>
  );
}

/** Lantern: the side panel that opens when a run gets stuck. What happened, what to do, why, and where to learn more. */
type LanPayload = { happened: string; todo: { label: string; action?: 'query' | 'rule' | 'ask' | 'draft' | 'fork' | 'match' | 'review' | 'answer' | 'form'; href?: string }[]; why: string; learn: string; learnLabel?: string; head?: string; trigger?: string; dismissed?: boolean; done?: string[]; helpful?: boolean };
function Lantern({ m, ctx }: { m: ChatMsg; ctx: Ctx }) {
  const p = m.payload as LanPayload;
  const { pending, run } = useAct();
  if (p.dismissed) return <p className="note"><span className="lanmark sm" aria-hidden="true" /> Lantern {p.trigger === 'how_to' ? 'answered a how-to question' : p.trigger === 'asked' ? 'was opened' : 'looked at this run'}. Open it again from the Lantern button.</p>;
  // Closing from inside the panel (Close or Escape) puts keyboard focus back on the Lantern button, not on the page.
  const close = () => run(async () => { await act.lanternAction(ctx.chatId, m.id, 'close'); focusLanternButton(); });
  return (
    <aside className="lantern" aria-label="Lantern" data-lan={m.id} tabIndex={-1} onKeyDown={(e) => { if (e.key === 'Escape' && !pending) { e.stopPropagation(); close(); } }}>
      <div className="lanh"><span className="lanmark" aria-hidden="true" /><h2>Lantern</h2><span className="desc">{p.head ?? 'This run got stuck'}</span><button className="btn ghost sm" style={{ marginLeft: 'auto' }} disabled={pending} onClick={close}>Close</button></div>
      <h3>What happened</h3><p>{p.happened}</p>
      <h3>What to do</h3>
      <div className="lantodo">{p.todo.map((t) => t.href
        ? <Link key={t.label} className="btn sm" href={t.href}>{t.label}</Link>
        : t.action === 'review' ? <button key={t.label} className="btn sm" onClick={goToReview}>{t.label}</button>
        : t.action === 'answer' ? <button key={t.label} className="btn sm" onClick={goToAnswer}>{t.label}</button>
        : t.action === 'form' ? <button key={t.label} className="btn sm" onClick={goToForm}>{t.label}</button>
        : <button key={t.label} className="btn sm" disabled={pending || p.done?.includes(t.action!)} onClick={() => run(() => act.lanternAction(ctx.chatId, m.id, t.action as Exclude<typeof t.action, 'review' | 'answer' | 'form' | undefined>))}>{p.done?.includes(t.action!) ? <Icon name="check" /> : null} {t.label}</button>)}</div>
      <h3>Why</h3><p>{p.why}</p>
      <h3>Learn more</h3><p><Link href={p.learn}>{p.learnLabel ?? 'Rules on the inputs, in this workflow\u2019s settings'}</Link></p>
      <div className="lanhelp">{p.helpful === undefined
        ? <><span className="desc">Did this help?</span><button className="btn ghost sm" disabled={pending} onClick={() => run(() => act.lanternAction(ctx.chatId, m.id, 'helpful'))}>Yes</button><button className="btn ghost sm" disabled={pending} onClick={() => run(() => act.lanternAction(ctx.chatId, m.id, 'not_helpful'))}>Not really</button></>
        : <span className="desc"><Icon name="check" /> {p.helpful ? 'Thanks. This helps Lantern know what works.' : 'Thanks. Ask in the message box and Tend will answer.'}</span>}</div>
    </aside>
  );
}

/** The Lantern button in the chat header: opens Lantern for what's on screen, and shows a dot when it has something to say. Also opens with ?. */
/** The open Lantern in the chat when it's out of sight (only possible where it sits in the chat, below 1280 px), else null. */
function lanternOutOfView(id: number | string): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`.msgs .lantern[data-lan="${id}"]`);
  if (!el || window.matchMedia('(min-width: 1280px)').matches) return null;
  const area = el.closest('.scrollarea')?.getBoundingClientRect();
  if (!area) return null;
  const dock = document.querySelector('.composerdock')?.getBoundingClientRect().top ?? area.bottom;
  const head = (el.querySelector('.lanh') ?? el).getBoundingClientRect();
  return head.top >= area.top && head.bottom <= Math.min(area.bottom, dock) ? null : el;
}
function showLantern(el: HTMLElement) {
  el.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
/** Lantern's "Go to the review": scroll to the latest review and put focus on the first line to check, else on Accept. */
function goToReview() {
  const r = [...document.querySelectorAll<HTMLElement>('.msgs .review')].at(-1);
  if (!r) return;
  r.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  r.querySelector<HTMLElement>('.st.red:not(:disabled), .st.amber:not(:disabled), .rfoot .btn.pri')?.focus({ preventScroll: true });
}
/** Lantern's Go to the answer: the latest single skill's answer, with focus on its Accept. */
function goToAnswer() {
  const a = [...document.querySelectorAll<HTMLElement>('.msgs [data-answer]')].at(-1);
  if (!a) return;
  a.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  a.querySelector<HTMLElement>('.racts .btn.pri:not(:disabled)')?.focus({ preventScroll: true });
}
/** Lantern's Go to the questions: the statement's questions before the match, with focus on the first one she can change. */
function goToForm() {
  const f = [...document.querySelectorAll<HTMLElement>('.msgs [data-form]')].at(-1);
  if (!f) return;
  f.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  f.querySelector<HTMLElement>('select:not(:disabled), .btn.pri:not(:disabled)')?.focus({ preventScroll: true });
}
function focusLanternButton() {
  requestAnimationFrame(() => document.querySelector<HTMLElement>('.chathead .lanbtn')?.focus());
}

function LanternButton({ chatId, msgs }: { chatId: string; msgs: ChatMsg[] }) {
  // The open Lantern if there is one (the button reopens an older one about the run after a how-to answer), else the latest.
  const lans = msgs.filter((x) => x.kind === 'lantern');
  const lan = lans.findLast((x) => !(x.payload as LanPayload).dismissed) ?? lans.at(-1);
  const open = !!lan && !(lan.payload as LanPayload).dismissed;
  // The dot is for a stuck run that's still the chat's latest: after a re-run, Monday's stuck Lantern has nothing to say.
  const latestRun = msgs.map((x) => (x.payload as { runId?: unknown }).runId).findLast((r): r is number => typeof r === 'number');
  const dot = !open && lans.some((x) => ['missing_input', 'stopped_input'].includes((x.payload as LanPayload).trigger ?? 'missing_input') && ((x.payload as { runId?: unknown }).runId ?? latestRun) === latestRun);
  const { pending, run } = useAct();
  // Below 1280 px Lantern sits in the chat, not beside it, so it can be scrolled out of sight. Then the button
  // brings it into view instead of closing a panel she can't see, and a Lantern it opens is scrolled to.
  const reveal = useRef(false);
  const toggle = useCallback(() => {
    if (pending) return;
    if (open && lan) {
      const el = lanternOutOfView(lan.id);
      if (el) return showLantern(el);
      return run(() => act.lanternAction(chatId, lan.id, 'close'));
    }
    reveal.current = true;
    run(() => act.openLanternAction(chatId));
  }, [open, lan, chatId, run, pending]);
  useEffect(() => {
    if (!reveal.current || !open || !lan) return;
    reveal.current = false;
    // After the chat's own scroll to the newest message, which runs after this effect. Keyboard focus moves into
    // the Lantern she asked for, so Tab reaches its actions next (a Lantern that opens on its own leaves focus alone).
    const id = lan.id;
    requestAnimationFrame(() => {
      const el = lanternOutOfView(id);
      if (el) showLantern(el);
      document.querySelector<HTMLElement>(`.lantern[data-lan="${id}"]`)?.focus({ preventScroll: true });
    });
  }, [open, lan]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== '?' || (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)))) return;
      e.preventDefault(); toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);
  return (
    // Not disabled while it works: a disabled button drops keyboard focus to the page.
    <button className={'lanbtn' + (open ? ' on' : '')} aria-pressed={open} aria-busy={pending || undefined} onClick={toggle} title="Lantern: what happened and what to do (?)">
      <span className="lanmark sm" aria-hidden="true" />Lantern{dot && <i className="landot" aria-label="Lantern has something for this run" />}
    </button>
  );
}

const WRAP_K: Record<string, [string, string]> = { gap: ['Skill gap', 'spark'], context: ['Missing context', 'file'], tonight: ['For tonight\u2019s run', 'moon'], keeper: ['Saved answer', 'check'] };
function Wrap({ m, ctx }: { m: ChatMsg; ctx: Ctx }) {
  const p = m.payload as { items: WrapItem[]; next: string | null };
  const { pending, run } = useAct();
  return (
    <div className="wrapcard">
      <div className="wraph"><b>What I took from this chat</b><span className="desc">{p.items.length} thing{p.items.length > 1 ? 's' : ''}</span></div>
      {p.items.map((it, i) => (
        <div className="witem" key={i}>
          <span className="ic"><Icon name={WRAP_K[it.k][1]} /></span>
          <div><div className="k">{WRAP_K[it.k][0]}</div><div>{it.t}</div>{it.d && <div className="desc" style={{ fontSize: 13, marginTop: 2 }}>{it.d}</div>}
            {it.state === 'ask' && it.k === 'gap' && <div className="racts"><button className="btn pri" disabled={pending} onClick={() => run(() => act.updateSkillAction(ctx.chatId, m.id, i))}>{pending ? 'Updating\u2026' : 'Update the skill'}</button><button className="btn" disabled={pending} onClick={() => run(() => act.wrapChoiceAction(ctx.chatId, m.id, i, 'once'))}>Just this once</button></div>}
            {it.state === 'ask' && it.k === 'context' && <div className="racts"><button className="btn pri" disabled={pending} onClick={() => run(() => act.wrapChoiceAction(ctx.chatId, m.id, i, 'context'))}>Always wait for the EUR statement</button>{!it.notOwner && <button className="btn" disabled={pending} onClick={() => run(() => act.wrapChoiceAction(ctx.chatId, m.id, i, 'required'))}>Make it required in Daily cash breaks</button>}<button className="btn ghost" disabled={pending} onClick={() => run(() => act.wrapChoiceAction(ctx.chatId, m.id, i, 'skip'))}>Skip</button></div>}
            {it.state !== 'ask' && it.res && <div className="desc" style={{ fontSize: 13, marginTop: 4, color: 'var(--moss)' }}>{it.res}</div>}
          </div>
        </div>
      ))}
      {/* Only the latest run's wrap-up offers the next step: after a re-run, the earlier run's wrap-up is history. */}
      {p.next && !ctx.drafted && m.id > ctx.latestReview && <div className="wnext"><span className="desc">Next in Daily cash breaks</span><button className="btn" disabled={pending} onClick={() => run(() => act.emailVendorAction(ctx.chatId))}><Icon name="leaf" /> {p.next}</button></div>}
    </div>
  );
}

/** The result of Update the skill: replayed against saved answers, then applied (with Undo) or held. */
function Offer({ m, ctx }: { m: ChatMsg; ctx: Ctx }) {
  const p = m.payload as { skillId: string; rule: string; version: number; applied: boolean; pass: number; total: number; pinnedFail: number; failed: { label: string; changed: { check: string; expected: string; got: string }[] }[]; state: string; back?: number };
  const [shown, setShown] = useState(m.fresh ? 0 : p.total);
  const { pending, run } = useAct();
  useEffect(() => {
    if (shown >= p.total) return;
    const h = setTimeout(() => setShown((x) => x + 1), 220);
    return () => clearTimeout(h);
  }, [shown, p.total]);
  const skill = ctx.skills[p.skillId];
  if (shown < p.total) return <div className="offer" role="status"><div>Updating {skill?.name}. Checking against {p.total} saved answers\u2026 {shown} of {p.total}</div><div className="bar"><i style={{ width: `${(shown / Math.max(p.total, 1)) * 100}%` }} /></div></div>;
  if (p.state === 'undone') return <div className="offer"><div>Undone. {skill?.name} is back to {vs(p.back ?? p.version - 1)}.</div></div>;
  if (p.state === 'held') return <div className="offer"><div><b>Not applied: {p.pass} of {p.total} saved answers still right.</b> {p.pinnedFail ? 'A pinned answer would change, so the skill stays as it is.' : 'Too many saved answers would change, so the skill stays as it is.'} Tonight\u2019s run will look at it with similar cases.</div>
    <div className="diff" style={{ marginTop: 4 }}><span className="plus">+ {p.rule}</span></div>
    {p.failed.slice(0, 3).map((f) => <p key={f.label} className="desc" style={{ fontSize: 13, marginTop: 4 }}>{f.label}: {f.changed.map((c) => `${c.check} would go from ${c.expected} to ${c.got}`).join(', ')}</p>)}</div>;
  return <div className="offer" role="region" aria-label="Update the skill">
    <div><b>{p.total === 0 ? 'No saved answers to check against yet' : p.pass === p.total ? `${p.total} still right` : `${p.pass} of ${p.total} still right`}. Applied as {vs(p.version)}.</b> Everyone using {skill?.name} gets it from now on.</div>
    <div className="diff" style={{ marginTop: 4 }}><span className="plus">+ {p.rule}</span></div>
    <div className="acts"><button className="btn" disabled={pending} onClick={() => run(() => act.undoSkillAction(ctx.chatId, m.id))}><Icon name="undo" /> Undo</button><Link className="btn ghost" href={skillPath(p.skillId)}>See what it learned</Link></div>
  </div>;
}
