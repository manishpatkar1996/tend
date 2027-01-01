'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { WfLanternData } from '@/lib/wf-lantern';
import { workflowLanternOpened } from '@/app/actions';

/** Lantern on a workflow page: a button in the header (with a dot when something is stuck) that opens a side panel. Also opens with ?. */
export function WfLantern({ data, workflowId }: { data: WfLanternData; workflowId: string }) {
  const [open, setOpen] = useState(false);
  // Each open by hand is counted on Adoption (topic `workflow`), like the chat's; closing isn't.
  const openNow = useRef(open);
  useEffect(() => { openNow.current = open; });
  const toggle = () => {
    if (!openNow.current) workflowLanternOpened(workflowId).catch(() => {});
    openNow.current = !openNow.current;
    setOpen(openNow.current);
  };
  const toggleRef = useRef(toggle);
  useEffect(() => { toggleRef.current = toggle; });
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  // Keyboard focus follows the panel: into it when it opens, back to the button when Close or Escape shuts it from inside.
  useEffect(() => { if (open) panel.current?.focus({ preventScroll: true }); }, [open]);
  const close = () => {
    const inside = !!panel.current?.contains(document.activeElement);
    setOpen(false);
    if (inside) btn.current?.focus({ preventScroll: true });
  };
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      if (e.key === '?') { e.preventDefault(); toggleRef.current(); }
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button ref={btn} className={'lanbtn' + (open ? ' on' : '')} style={{ marginLeft: 0 }} aria-pressed={open} onClick={toggle} title="Lantern: what's happening and what to do (?)">
        <span className="lanmark sm" aria-hidden="true" />Lantern{data.dot && !open && <i className="landot" aria-label="Lantern has something for this workflow" />}
      </button>
      {open && (
        <aside ref={panel} className="lantern wflantern" aria-label="Lantern" tabIndex={-1}>
          <div className="lanh"><span className="lanmark" aria-hidden="true" /><h2>Lantern</h2><span className="desc">{data.head}</span><button className="btn ghost sm" style={{ marginLeft: 'auto' }} onClick={close}>Close</button></div>
          <h3>What happened</h3><p>{data.happened}</p>
          <h3>What to do</h3>
          <div className="lantodo">{data.todo.map((t) => <Link key={t.label} className="btn sm" href={t.href} onClick={() => setOpen(false)}>{t.label}</Link>)}</div>
          <h3>Why</h3><p>{data.why}</p>
          <h3>Learn more</h3>
          {data.learn.map((l) => <p key={l.href}><Link href={l.href} onClick={() => setOpen(false)}>{l.label}</Link></p>)}
          <p style={{ marginTop: 10 }}><Link className="btn sm pri" href={data.ask}>Ask Tend about this workflow</Link></p>
        </aside>
      )}
    </>
  );
}
