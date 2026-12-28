'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

export type WfLanternData = { head: string; happened: string; todo: { label: string; href: string }[]; why: string; learn: { label: string; href: string }[]; ask: string; dot: boolean };

/** Lantern on a workflow page: a button in the header (with a dot when something is stuck) that opens a side panel. Also opens with ?. */
export function WfLantern({ data }: { data: WfLanternData }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      if (e.key === '?') { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button className={'lanbtn' + (open ? ' on' : '')} style={{ marginLeft: 0 }} aria-pressed={open} onClick={() => setOpen((o) => !o)} title="Lantern: what's happening and what to do (?)">
        <span className="lanmark sm" aria-hidden="true" />Lantern{data.dot && !open && <i className="landot" aria-label="Lantern has something for this workflow" />}
      </button>
      {open && (
        <aside className="lantern wflantern" aria-label="Lantern">
          <div className="lanh"><span className="lanmark" aria-hidden="true" /><b>Lantern</b><span className="desc">{data.head}</span><button className="btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => setOpen(false)}>Close</button></div>
          <h4>What happened</h4><p>{data.happened}</p>
          <h4>What to do</h4>
          <div className="lantodo">{data.todo.map((t) => <Link key={t.label} className="btn sm" href={t.href} onClick={() => setOpen(false)}>{t.label}</Link>)}</div>
          <h4>Why</h4><p>{data.why}</p>
          <h4>Learn more</h4>
          {data.learn.map((l) => <p key={l.href}><Link href={l.href} onClick={() => setOpen(false)}>{l.label}</Link></p>)}
          <p style={{ marginTop: 10 }}><Link className="btn sm pri" href={data.ask}>Ask Tend about this workflow</Link></p>
        </aside>
      )}
    </>
  );
}
