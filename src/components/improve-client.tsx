'use client';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { acceptSuggestion, answerQuestion, rejectSuggestion, runOvernight, undoSuggestion } from '@/app/actions';
import { Icon } from './icon';
import { closeMenu } from './shell-client';

export type Suggestion = { id: string; kind: string; title: string; detail: string | null; tag: string | null; status: string; result: string | null; apply: string | null };
const ICON: Record<string, string> = { skill_change: 'spark', preference: 'spark', access: 'spark', info: 'check', changed: 'spark', tip: 'leaf', held: 'lock', ask: 'users', add_step: 'flow', input_change: 'flow', workflow_change: 'flow' };
const ACTIONABLE = new Set(['skill_change', 'preference', 'access', 'add_step', 'input_change', 'workflow_change']);

/** One suggestion: accept or not now; a question gets two answers; an accepted skill change can be seen or undone. */
export function SuggestionItem({ x, chatId }: { x: Suggestion; chatId?: string | null }) {
  const [pending, start] = useTransition();
  const [seeChat, setSeeChat] = useState<string | null>(chatId ?? null);
  const open = x.status === 'open';
  return (
    <div className="ritem" data-suggestion={x.id} style={pending ? { opacity: 0.6 } : undefined}>
      <span className="ic"><Icon name={ICON[x.kind] ?? 'spark'} /></span>
      <div>
        <div>{x.title}</div>
        {x.detail && <div className="desc" style={{ fontSize: 13, marginTop: 2 }}>{x.detail}</div>}
        {x.tag && <div className="imptag">{x.tag}</div>}
        <div className="racts">
          {open && ACTIONABLE.has(x.kind) && <>
            <button className="btn pri" disabled={pending} onClick={() => start(async () => { const r = await acceptSuggestion(x.id); if (r?.chatId) setSeeChat(r.chatId); })}>{pending ? 'Applying\u2026' : 'Accept'}</button>
            <button className="btn ghost" disabled={pending} onClick={() => start(() => rejectSuggestion(x.id))}>Not now</button>
          </>}
          {open && x.kind === 'ask' && <>
            <button className="btn" disabled={pending} onClick={() => start(() => answerQuestion(x.id, 'Fine under $75'))}>Yes, fine</button>
            <button className="btn ghost" disabled={pending} onClick={() => start(() => answerQuestion(x.id, 'Keep it Amber'))}>Keep it Amber</button>
          </>}
          {!open && x.result && <span className="desc" role="status" style={{ fontSize: 13, color: x.status === 'accepted' ? 'var(--moss)' : 'var(--muted)' }}>{x.result}</span>}
          {x.status === 'accepted' && x.apply === 'skill' && seeChat && <Link className="btn" href={`/chat/${seeChat}`}>See it</Link>}
          {x.status === 'accepted' && x.apply === 'skill' && <button className="btn ghost" disabled={pending} onClick={() => start(() => undoSuggestion(x.id))}><Icon name="undo" /> Undo</button>}
        </div>
      </div>
    </div>
  );
}

/** The sidebar's Next day button and the overlay that shows what Tend learned from the day. */
/** Next day (demo only): runs the day's learning and moves the clock. In the product, learning runs on its own. */
export function NextDay({ day }: { day: number }) {
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday'];
  const [pending, start] = useTransition();
  const [night, setNight] = useState<{ steps: [string, string][]; day: number; next: number } | null>(null);
  const [shown, setShown] = useState(0);
  const router = useRouter();
  useEffect(() => {
    if (!night || shown >= night.steps.length) return;
    const h = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 500 : 650);
    return () => clearTimeout(h);
  }, [night, shown]);
  if (day >= 3 && !night) return <p className="demo" style={{ marginTop: 6 }}>Thursday is the last day of the story. Reset to start again.</p>;
  return (
    <>
      <button className="btn" style={{ marginTop: 8, width: '100%' }} disabled={pending} onClick={() => start(async () => { setShown(0); setNight(await runOvernight()); })}><Icon name="moon" /> {pending ? 'Moving on\u2026' : 'Next day'}</button>
      {night && (
        <div className="nightov" role="dialog" aria-label="Next day"><div className="moon" />
          <div className="nightbox">
            <h2>{DAYS[night.day]} night</h2>
            <p className="sub">Tend reads the day&rsquo;s work and drafts improvements. Nobody has to write a rule. In the demo this button moves the clock; in the product it happens on its own.</p>
            {night.steps.map(([t, d], k) => <div key={k} className={'nstep' + (k < shown ? ' on done' : k === shown ? ' on' : '')}><span className="ck">{k < shown ? <Icon name="check" /> : ''}</span><div><b>{t}</b><small>{d}</small></div></div>)}
            <div style={{ marginTop: 24 }}>{shown >= night.steps.length ? <button className="btn pri" onClick={() => { setNight(null); closeMenu(); router.push('/'); router.refresh(); }}>Start {DAYS[night.next]}</button> : <span className="sub">Working&hellip;</span>}</div>
          </div>
        </div>
      )}
    </>
  );
}
