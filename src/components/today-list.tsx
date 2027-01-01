'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Icon } from './icon';
import { SrcTag } from './src-tag';
import { setTaskState } from '@/app/actions';
import { openTaskAction } from '@/app/chat-actions';
import { wfPath } from '@/lib/slugs';
import { quoted } from '@/lib/format';

export type TodayRow = {
  id: string;
  grp: string;
  type: string;
  title: string;
  meta: string | null;
  sourceApp: string | null;
  sourceWhere: string | null;
  result: string | null;
  workflowId: string | null;
  workflowName: string | null;
  skillName: string | null;
  noSkill: boolean;
  coach: string | null;
  action: string | null;
  href: string | null;
  primary: boolean;
  steps: string[];
  later: boolean;
  /** Opened from Home and not finished: the row says what it's waiting for and goes back to its chat. */
  started: boolean;
};

const TYPE_ICON: Record<string, string> = { nda: 'file', markup: 'file', license: 'file', followup: 'send', message: 'chat', compliance: 'shield', insight: 'chart', ready: 'check' };
const STATE: Record<string, [string, string]> = { needs: ['Needs you', 'needs'], ready: ['Ready', 'ready'], waiting: ['Waiting', 'waiting'] };

const FALLBACK_STEPS = ['Reading the item', 'Checking the inputs', 'Starting the workflow'];

/** The row's action. A run shows its steps on the row while Tend opens it, so nobody stares at a frozen button. */
function Action({ r, onRun }: { r: TodayRow; onRun?: (running: boolean) => void }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  if (!r.action) return null;
  if (r.href) return <Link className={'btn' + (r.primary ? ' pri' : '')} href={r.href}>{r.action}</Link>;
  return (
    <span className="taskbtn">
      <button className={'btn' + (r.primary ? ' pri' : '')} disabled={pending} onClick={() => {
        onRun?.(true); // outside the transition, so the steps show at once
        start(async () => {
          try {
            const msg = await openTaskAction(r.id);
            if (msg) { setNote(msg); onRun?.(false); }
          } catch (e) { onRun?.(false); throw e; }
        });
      }}>{pending ? 'Working\u2026' : r.action}</button>
      {note && <span className="desc" role="status">{note}</span>}
    </span>
  );
}

function Progress({ steps }: { steps: string[] }) {
  const list = steps.length ? steps : FALLBACK_STEPS;
  const [i, setI] = useState(0);
  // Opening a run reads the item and checks its inputs; it stops before any step that needs a person.
  const reach = Math.min(2, list.length) - 1;
  useEffect(() => {
    const t = setInterval(() => setI((n) => Math.min(reach, n + 1)), 900);
    return () => clearInterval(t);
  }, [reach]);
  return (
    <div className="qprog" role="status" aria-live="polite">
      <span className="qprogbar"><i style={{ width: `${((i + 1) / list.length) * 100}%` }} /></span>
      <span>Step {i + 1} of {list.length}: {list[i]}</span>
    </div>
  );
}

/** A waiting item: a short note to whoever has it, to copy into your own email or chat. Tend never sends it. */
function Chase({ r }: { r: TodayRow }) {
  const who = /with (\w+)/.exec(r.meta ?? '')?.[1];
  const text = `Hi${who ? ' ' + who : ''}, checking in on ${quoted(r.title)}. Is there anything you need from me to move it along?`;
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!shown) return <button className="btn" onClick={() => setShown(true)}>Chase</button>;
  return (
    <div className="chase">
      <p>{text}</p>
      <div className="chaseact">
        <button className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(text); } catch { /* clipboard blocked: the text is on screen to select */ } setCopied(true); }}>{copied ? 'Copied' : 'Copy'}</button>
        <button className="linkbtn" onClick={() => { setShown(false); setCopied(false); }}>Close</button>
      </div>
      <span className="desc">Paste it into your own email or chat. Tend doesn’t send it.</span>
    </div>
  );
}

/** Today on Home: every item with its workflow, opened in a side sheet, set aside in place, and walked with J and K. */
export function TodayList({ rows, canSetAside }: { rows: TodayRow[]; canSetAside: boolean }) {
  const [sel, setSel] = useState(-1);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string; state: 'later' | 'not_mine' } | null>(null);
  const [pending, start] = useTransition();
  const [running, setRunning] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const now = useMemo(() => rows.filter((r) => !r.later), [rows]);
  const later = useMemo(() => rows.filter((r) => r.later), [rows]);
  const all = useMemo(() => [...now, ...later], [now, later]);
  const sheet = all.find((r) => r.id === open) ?? null;

  const aside = (r: TodayRow, state: 'later' | 'not_mine' | null) => start(async () => {
    await setTaskState(r.id, state);
    setOpen(null);
    // Not mine only takes the item off her Today (it isn't passed to anyone), so the note says that and no more.
    setNote(state ? { id: r.id, state, text: state === 'later' ? `Moved ${quoted(r.title)} to Later today.` : `Marked ${quoted(r.title)} as not yours and took it off Today.` } : null);
  });

  // A dialog gives focus back to what opened it: the item's title, if the item is still listed.
  const opener = useRef<string | null>(null);
  useEffect(() => {
    if (open) { opener.current = open; return; }
    const id = opener.current;
    opener.current = null;
    if (id) list.current?.querySelector<HTMLElement>(`[data-task="${CSS.escape(id)}"] .qopen`)?.focus({ preventScroll: true });
  }, [open]);
  // Tab and Shift+Tab stay inside the open sheet (it's modal), wrapping from the last control to the first.
  const trap = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab') return;
    const els = [...e.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])')];
    if (!els.length) return;
    const [first, last] = [els[0], els[els.length - 1]];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' && open) { setOpen(null); return; }
      // The sheet is modal: J and K walk the list behind it only once it's closed, or focus would leave the dialog.
      if (open) return;
      if (e.key !== 'j' && e.key !== 'k' && e.key !== 'Enter') return;
      if (e.key === 'Enter') {
        if (sel >= 0 && document.activeElement?.closest('[data-task]') && !document.activeElement?.closest('.qrowact')) { e.preventDefault(); setOpen(all[sel]?.id ?? null); }
        return;
      }
      e.preventDefault();
      const n = e.key === 'j' ? Math.min(all.length - 1, sel + 1) : Math.max(0, sel - 1);
      setSel(n);
      list.current?.querySelectorAll<HTMLElement>('[data-task] .qopen')[n]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sel, all, open]);

  const row = (r: TodayRow, i: number) => (
    <div key={r.id} className={'qrow' + (r.grp === 'waiting' || r.later ? ' muted' : '') + (i === sel ? ' sel' : '') + (running === r.id ? ' running' : '')} data-task={r.id} data-state={r.grp} aria-busy={running === r.id || undefined}>
      <span className="qi"><Icon name={TYPE_ICON[r.type] || 'file'} /></span>
      <div className="qbody">
        <div className="qsrc"><span className={'state ' + (STATE[r.grp]?.[1] ?? '')}>{r.started ? 'Started' : r.later ? 'Later' : STATE[r.grp]?.[0] ?? r.grp}</span><SrcTag app={r.sourceApp} where={r.sourceWhere} /><span className="desc">{r.meta}</span></div>
        <button className="qt qopen" onClick={() => { setSel(i); setOpen(r.id); }} onFocus={() => setSel(i)} aria-haspopup="dialog">{r.title}{r.result && <span className="pill" style={{ marginLeft: 4 }}>{r.result}</span>}</button>
        {(r.workflowName || r.skillName) && (
          <div className="qx">
            {r.workflowName && <span className="wfmini"><Icon name="flow" /> {r.workflowName}</span>}
            {r.skillName && <span className="mini"><Icon name="leaf" /> {r.skillName}</span>}
            {r.noSkill && <span className="mini gapmini">No skill yet</span>}
          </div>
        )}
        {running === r.id ? <Progress steps={r.steps} /> : r.coach && <div className="coach">{r.coach}</div>}
        {r.grp === 'waiting' && !r.action && <Chase r={r} />}
      </div>
      <div className="qrowact"><Action r={r} onRun={(on) => setRunning(on ? r.id : null)} /></div>
    </div>
  );

  return (
    <>
      {note && (
        <p className="setaside" role="status">{note.text} <button className="linkbtn" disabled={pending} onClick={() => { const r = all.find((x) => x.id === note.id); if (r) aside(r, null); else start(async () => { await setTaskState(note.id, null); setNote(null); }); }}>Undo</button></p>
      )}
      <div className="list todaylist" ref={list}>
        {now.map((r, i) => row(r, i))}
        {later.length > 0 && <div className="laterhead"><span className="kicker">Later today</span></div>}
        {later.map((r, i) => row(r, now.length + i))}
      </div>
      <p className="keys desc"><kbd>J</kbd> <kbd>K</kbd> to move, <kbd>Enter</kbd> to open</p>
      {sheet && (
        <div className="sheetwrap" onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={sheet.title} onKeyDown={trap}>
            <div className="sheethead">
              <span className={'state ' + (STATE[sheet.grp]?.[1] ?? '')}>{sheet.started ? 'Started' : sheet.later ? 'Later' : STATE[sheet.grp]?.[0]}</span>
              <button className="iconbtn" aria-label="Close" onClick={() => setOpen(null)} autoFocus><Icon name="x" /></button>
            </div>
            <h2>{sheet.title}</h2>
            <div className="qsrc" style={{ marginTop: 6 }}><SrcTag app={sheet.sourceApp} where={sheet.sourceWhere} /><span className="desc">{sheet.meta}</span></div>
            {sheet.workflowName ? (
              <div className="sheetsec">
                <span className="kicker">What Tend will do</span>
                <p><b>{sheet.workflowName}</b>{sheet.skillName ? `, with ${sheet.skillName}` : ''}</p>
                {sheet.steps.length > 0 && <ol className="sheetsteps">{sheet.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>}
                {sheet.workflowId && <Link className="linkbtn" href={wfPath(sheet.workflowId)}>See the workflow</Link>}
              </div>
            ) : sheet.skillName ? (
              <div className="sheetsec"><span className="kicker">What Tend will do</span><p>Run {sheet.skillName} on this item.</p></div>
            ) : null}
            {sheet.coach && <div className="sheetsec"><span className="kicker">{sheet.started ? 'Where it is' : 'Tip'}</span><p>{sheet.coach}</p></div>}
            {sheet.grp === 'waiting' && !sheet.action && <div className="sheetsec" style={{ alignItems: 'flex-start' }}><Chase r={sheet} /></div>}
            <div className="sheetact">
              <Action r={{ ...sheet, primary: true }} />
              {canSetAside && !sheet.started && !sheet.later && <button className="btn" disabled={pending} onClick={() => aside(sheet, 'later')}>Later today</button>}
              {canSetAside && sheet.later && <button className="btn" disabled={pending} onClick={() => aside(sheet, null)}>Back to today</button>}
              {canSetAside && !sheet.started && <button className="btn ghost" disabled={pending} onClick={() => aside(sheet, 'not_mine')}>Not mine</button>}
            </div>
            <p className="desc" style={{ fontSize: 12.5, marginTop: 10 }}>Tend reads and drafts. It never sends, approves or pays.</p>
          </div>
        </div>
      )}
    </>
  );
}
