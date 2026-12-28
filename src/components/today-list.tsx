'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Icon } from './icon';
import { SrcTag } from './src-tag';
import { TaskButton } from './chat-client';
import { setTaskState } from '@/app/actions';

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
};

const TYPE_ICON: Record<string, string> = { nda: 'file', markup: 'file', license: 'file', followup: 'send', message: 'chat', compliance: 'shield', insight: 'chart', ready: 'check' };
const STATE: Record<string, [string, string]> = { needs: ['Needs you', 'needs'], ready: ['Ready', 'ready'], waiting: ['Waiting', 'waiting'] };

function Action({ r }: { r: TodayRow }) {
  if (!r.action) return null;
  return r.href ? <Link className={'btn' + (r.primary ? ' pri' : '')} href={r.href}>{r.action}</Link> : <TaskButton taskId={r.id} label={r.action} primary={r.primary} />;
}

/** Today on Home: every item with its workflow, opened in a side sheet, set aside in place, and walked with J and K. */
export function TodayList({ rows, canSetAside }: { rows: TodayRow[]; canSetAside: boolean }) {
  const [sel, setSel] = useState(-1);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string; state: 'later' | 'not_mine' } | null>(null);
  const [pending, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const now = useMemo(() => rows.filter((r) => !r.later), [rows]);
  const later = useMemo(() => rows.filter((r) => r.later), [rows]);
  const all = useMemo(() => [...now, ...later], [now, later]);
  const sheet = all.find((r) => r.id === open) ?? null;

  const aside = (r: TodayRow, state: 'later' | 'not_mine' | null) => start(async () => {
    await setTaskState(r.id, state);
    setOpen(null);
    setNote(state ? { id: r.id, state, text: state === 'later' ? `Moved “${r.title}” to Later today.` : `Marked “${r.title}” as not yours. Tend will send items like it elsewhere.` } : null);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' && open) { setOpen(null); return; }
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
    <div key={r.id} className={'qrow' + (r.grp === 'waiting' || r.later ? ' muted' : '') + (i === sel ? ' sel' : '')} data-task={r.id} data-state={r.grp}>
      <span className="qi"><Icon name={TYPE_ICON[r.type] || 'file'} /></span>
      <div className="qbody">
        <div className="qsrc"><span className={'state ' + (STATE[r.grp]?.[1] ?? '')}>{r.later ? 'Later' : STATE[r.grp]?.[0] ?? r.grp}</span><SrcTag app={r.sourceApp} where={r.sourceWhere} /><span className="desc">{r.meta}</span></div>
        <button className="qt qopen" onClick={() => { setSel(i); setOpen(r.id); }} onFocus={() => setSel(i)} aria-haspopup="dialog">{r.title}{r.result && <span className="pill" style={{ marginLeft: 4 }}>{r.result}</span>}</button>
        {(r.workflowName || r.skillName) && (
          <div className="qx">
            {r.workflowName && <span className="wfmini"><Icon name="flow" /> {r.workflowName}</span>}
            {r.skillName && <span className="mini"><Icon name="leaf" /> {r.skillName}</span>}
            {r.noSkill && <span className="mini gapmini">No skill yet</span>}
          </div>
        )}
        {r.coach && <div className="coach">{r.coach}</div>}
      </div>
      <div className="qrowact"><Action r={r} /></div>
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
          <aside className="sheet" role="dialog" aria-modal="true" aria-label={sheet.title}>
            <div className="sheethead">
              <span className={'state ' + (STATE[sheet.grp]?.[1] ?? '')}>{sheet.later ? 'Later' : STATE[sheet.grp]?.[0]}</span>
              <button className="iconbtn" aria-label="Close" onClick={() => setOpen(null)} autoFocus><Icon name="x" /></button>
            </div>
            <h2>{sheet.title}</h2>
            <div className="qsrc" style={{ marginTop: 6 }}><SrcTag app={sheet.sourceApp} where={sheet.sourceWhere} /><span className="desc">{sheet.meta}</span></div>
            {sheet.workflowName ? (
              <div className="sheetsec">
                <span className="kicker">What Tend will do</span>
                <p><b>{sheet.workflowName}</b>{sheet.skillName ? `, with ${sheet.skillName}` : ''}</p>
                {sheet.steps.length > 0 && <ol className="sheetsteps">{sheet.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>}
                {sheet.workflowId && <Link className="linkbtn" href={`/workflows/${sheet.workflowId}`}>See the workflow</Link>}
              </div>
            ) : sheet.skillName ? (
              <div className="sheetsec"><span className="kicker">What Tend will do</span><p>Run {sheet.skillName} on this item.</p></div>
            ) : null}
            {sheet.coach && <div className="sheetsec"><span className="kicker">Tip</span><p>{sheet.coach}</p></div>}
            <div className="sheetact">
              <Action r={{ ...sheet, primary: true }} />
              {canSetAside && !sheet.later && <button className="btn" disabled={pending} onClick={() => aside(sheet, 'later')}>Later today</button>}
              {canSetAside && sheet.later && <button className="btn" disabled={pending} onClick={() => aside(sheet, null)}>Back to today</button>}
              {canSetAside && <button className="btn ghost" disabled={pending} onClick={() => aside(sheet, 'not_mine')}>Not mine</button>}
            </div>
            <p className="desc" style={{ fontSize: 12.5, marginTop: 10 }}>Tend reads and drafts. It never sends, approves or pays.</p>
          </aside>
        </div>
      )}
    </>
  );
}
