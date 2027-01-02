'use client';
// The live parts of a chat: the answer being written (streamed from /api/chat/[id]/reply), the text renderer for
// Tend's replies, and the follow-up suggestions under the last answer.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from './icon';

/** `lost`: the stream ended without the server saying it was done (a dropped connection, a server that stopped). */
type Live = { status: string; steps: string[]; text: string; done: boolean; error: string | null; lost?: boolean };
const EMPTY: Live = { status: 'Reading the chat', steps: [], text: '', done: false, error: null };

/** Streams the reply to the waiting message. Returns what to show while it's written, a way to stop it, and a way to ask again. */
export function useReplyStream(chatId: string, waitingId: number | null) {
  const router = useRouter();
  const [live, setLive] = useState<Live | null>(null);
  const [attempt, setAttempt] = useState(0);
  const started = useRef<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    // Once nothing is waiting, the slot is free: Ask again after a failed reply puts the same question back, and it streams again.
    if (waitingId == null) { started.current = null; return; }
    const key = `${waitingId}:${attempt}`;
    if (started.current === key) return;
    started.current = key;
    const ac = new AbortController();
    ctrl.current = ac;
    setLive(EMPTY);
    let finished = false;
    (async () => {
      try {
        const res = await fetch(`/api/chat/${chatId}/reply`, { method: 'POST', signal: ac.signal });
        if (!res.body) throw new Error('No reply stream');
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            const e = JSON.parse(line) as { t: string; text?: string; d?: string; label?: string };
            if (e.t === 'done') finished = true;
            setLive((l) => {
              const cur = l ?? EMPTY;
              if (e.t === 'status') return { ...cur, status: e.text ?? cur.status };
              if (e.t === 'tool') return { ...cur, status: e.label ?? cur.status, steps: cur.steps.includes(e.label ?? '') ? cur.steps : [...cur.steps, e.label ?? ''] };
              if (e.t === 'text') return { ...cur, status: 'Writing', text: cur.text + (e.d ?? '') };
              if (e.t === 'error') return { ...cur, error: e.text ?? 'Something went wrong' };
              if (e.t === 'done') return { ...cur, done: true };
              return cur;
            });
          }
        }
      } catch {
        // The connection dropped. If the server got the question it keeps writing and saves the answer.
      }
      // Stop ends with "done" too (the server saves what was written), so a stream without it never finished.
      setLive((l) => (l ? { ...l, done: true, lost: !finished } : l));
      router.refresh();
    })();
    return () => { /* keep streaming across re-renders; leaving the page ends only the reading, not the answer */ };
  }, [chatId, waitingId, attempt, router]);

  // Stop asks the server to stop; the stream then ends on its own with what was written.
  const stop = useCallback(() => { setLive((l) => (l ? { ...l, status: 'Stopping' } : l)); void fetch(`/api/chat/${chatId}/stop`, { method: 'POST' }); }, [chatId]);
  const clear = useCallback(() => setLive(null), []);
  // Ask again after a lost stream whose question is still waiting (the server never got it).
  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { live, stop, clear, retry };
}

/**
 * The answer while it's being written: what Tend is doing, then the words, with a caret. If the stream is lost, it
 * says so instead of spinning: Ask again when the question never reached Tend, Check again when Tend may still be writing.
 */
export function LiveReply({ live, onStop, onRetry, onCheck, openLine }: { live: Live; onStop: () => void; onRetry?: () => void; onCheck?: () => void; openLine?: (n: number) => void }) {
  const writing = live.text.length > 0;
  if (live.done && live.lost) return (
    <>
      {writing && <div className="a reply"><div className="rich"><RichText text={live.text} openLine={openLine} /></div></div>}
      <div className="a errreply" role="alert">
        <p><Icon name="alert" /> {onRetry ? 'The answer didn\u2019t arrive.' : 'The connection dropped while Tend was answering.'}</p>
        <p className="desc">{onRetry ? 'Tend didn\u2019t get your question. Nothing was changed.' : 'If Tend finished, Check again shows the answer. If nothing comes, send the question again.'}</p>
        {onRetry ? <button className="btn sm" onClick={onRetry}>Ask again</button> : onCheck && <button className="btn sm" onClick={onCheck}>Check again</button>}
      </div>
    </>
  );
  return (
    <div className="a live" aria-live="polite" aria-busy={!live.done}>
      {(!writing || live.steps.length > 0) && (
        <div className="livesteps">
          {live.steps.map((s) => <span key={s} className="livestep done"><Icon name="check" /> {s}</span>)}
          {!writing && <span className="livestep now"><span className="pulse" aria-hidden="true" /> <span className="shimmer">{live.status}</span></span>}
        </div>
      )}
      {writing && <div className="rich"><RichText text={live.text} openLine={openLine} /><span className="caret" aria-hidden="true" /></div>}
      {!live.done && <button className="stopbtn" onClick={onStop}><span className="sq" aria-hidden="true" /> Stop</button>}
    </div>
  );
}

// Inline marks: **bold**, `code`, and "line 6" / "lines 4 and 7" as links into the document.
function inline(text: string, openLine?: (n: number) => void, key = '') {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*)|(`[^`]+`)|(\b(lines? (\d+))(?:((?:,| and| to|-)\s?)(\d+))?)/gi;
  let i = 0; let m: RegExpExecArray | null; let n = 0;
  const lineBtn = (k: string, label: string, a: number) => <button key={k} className="lineref" onClick={() => openLine!(a)} title={`Open line ${a} in the document`}>{label}</button>;
  while ((m = re.exec(text))) {
    if (m.index > i) out.push(text.slice(i, m.index));
    const k = `${key}-${n++}`;
    if (m[1]) out.push(<b key={k}>{m[1].slice(2, -2)}</b>);
    else if (m[2]) out.push(<code key={k}>{m[2].slice(1, -1)}</code>);
    else if (m[3]) {
      // "lines 4 and 7": each number opens its own line.
      if (!openLine) out.push(m[3]);
      else {
        out.push(lineBtn(k, m[4], Number(m[5])));
        if (m[7]) out.push(m[6], lineBtn(`${k}b`, m[7], Number(m[7])));
      }
    }
    i = m.index + m[0].length;
  }
  if (i < text.length) out.push(text.slice(i));
  return out;
}

/** Tend's replies: paragraphs, "- " lists and numbered steps, with the inline marks above. No HTML is ever injected. */
export function RichText({ text, openLine }: { text: string; openLine?: (n: number) => void }) {
  const blocks = text.replace(/\r/g, '').split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, bi) => {
        const lines = b.split('\n').filter((l) => l.trim());
        if (!lines.length) return null;
        const bullet = lines.every((l) => /^\s*[-*•]\s+/.test(l));
        const num = lines.every((l) => /^\s*\d+[.)]\s+/.test(l));
        if (bullet) return <ul key={bi}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*[-*•]\s+/, ''), openLine, `${bi}-${li}`)}</li>)}</ul>;
        if (num) return <ol key={bi}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*\d+[.)]\s+/, ''), openLine, `${bi}-${li}`)}</li>)}</ol>;
        // A paragraph followed by a list in the same block.
        const firstList = lines.findIndex((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l));
        if (firstList > 0) {
          const head = lines.slice(0, firstList).join(' ');
          const rest = lines.slice(firstList);
          const ordered = /^\s*\d/.test(rest[0]);
          const items = rest.map((l, li) => <li key={li}>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''), openLine, `${bi}-l${li}`)}</li>);
          return <Fragment key={bi}><p>{inline(head, openLine, `${bi}-h`)}</p>{ordered ? <ol>{items}</ol> : <ul>{items}</ul>}</Fragment>;
        }
        return <p key={bi}>{inline(lines.join(' '), openLine, String(bi))}</p>;
      })}
    </>
  );
}

const plain = (x: string) => x.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Next questions worth asking, from where the chat stands, leaving out any already asked in this chat. Clicking one sends it.
 * With the review's counts, a run with nothing open isn't asked about open lines (it asks about the explained ones instead).
 * A corporate action notice is asked about as a notice, and a chat where a skill already answered (Priya's question, the
 * position file) is asked about that answer, not what Tend can do in general. A statement whose run has started (`running`:
 * its inputs were checked) isn't asked which workflow fits it; before the match (`asking`) it's asked about the questions.
 * A lead (`lead`: Alex) with nothing in the chat is asked about the team, not about runs he doesn't have.
 */
export function suggestionsFor(s: { hasReview: boolean; accepted: boolean; drafted: boolean; hasDoc: boolean; lastAnswer: string; asked?: string[]; open?: number; explained?: number; docKind?: string; answered?: boolean; running?: boolean; asking?: boolean; lead?: boolean }): string[] {
  const out: string[] = [];
  const open = s.open ?? 1;
  const explained = s.explained ? ['What was explained, and why?'] : [];
  if (s.hasReview && !s.accepted) out.push('What still needs my decision?', ...(open ? ['Why is anything marked open?'] : explained), 'Summarise where this stands');
  else if (s.hasReview && !s.drafted) out.push(...(open ? ['What\u2019s still open?', 'Who should I query about it?'] : explained), 'Summarise where this stands');
  else if (s.drafted) out.push('Summarise where this stands', 'What do I do after sending the query?');
  // Daily cash breaks already started on the statement: before the match it waits on her questions; stopped, it says why.
  else if (s.asking) out.push('What does this statement show?', 'Why does Tend ask these questions?', 'Summarise where this stands');
  else if (s.running) out.push('Summarise where this stands', 'What does this statement show?');
  else if (s.hasDoc) out.push(`What does this ${s.docKind === 'corporate_action' ? 'notice' : 'statement'} show?`, 'Which workflow fits this?');
  else if (s.answered) out.push('Summarise where this stands', 'What did my last runs find?');
  else if (s.lead) out.push('Where do people get stuck?', 'What did Tend learn this week?');
  else out.push('What can Tend do for cash breaks?', 'What did my last runs find?');
  const asked = new Set((s.asked ?? []).map(plain));
  return out.filter((q) => !asked.has(plain(q)) && !s.lastAnswer.toLowerCase().includes(q.toLowerCase().slice(0, 18))).slice(0, 2);
}

export function Suggestions({ items, onPick, disabled }: { items: string[]; onPick: (q: string) => void; disabled?: boolean }) {
  if (!items.length) return null;
  return <div className="sugg" role="group" aria-label="Suggested questions">{items.map((q) => <button key={q} className="suggbtn" disabled={disabled} onClick={() => onPick(q)}>{q}</button>)}</div>;
}

/** Copy a reply's text. */
export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button className="msgact" aria-label={done ? 'Copied' : 'Copy reply'} title="Copy" onClick={async () => { try { await navigator.clipboard.writeText(text); } catch { /* blocked */ } setDone(true); setTimeout(() => setDone(false), 1500); }}><Icon name={done ? 'check' : 'copy'} />{done ? 'Copied' : 'Copy'}</button>;
}
