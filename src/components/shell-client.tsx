'use client';
import { useState, useTransition } from 'react';
import { setPersona, resetStory } from '@/app/actions';
import { Icon } from './icon';

export function PersonaSwitch({ current, personas }: { current: string; personas: { id: string; first: string; initials: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <div className="personas" role="group" aria-label="View as" style={pending ? { opacity: 0.6 } : undefined}>
      {personas.map((p) => (
        <button key={p.id} className={'persona' + (p.id === current ? ' on' : '')} aria-pressed={p.id === current} onClick={() => start(() => setPersona(p.id))}>
          <span className="av">{p.initials}</span>{p.first}
        </button>
      ))}
    </div>
  );
}

export function ResetButton() {
  const [pending, start] = useTransition();
  return <button className="linkbtn" disabled={pending} onClick={() => start(() => resetStory())}>{pending ? 'Resetting…' : 'Reset'}</button>;
}

export function SideFrame({ side, label, children }: { side: React.ReactNode; label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="shell">
      <aside aria-label="Sidebar" className={'side' + (open ? ' open' : '')} onClick={(e) => { if ((e.target as HTMLElement).closest('a, .persona')) setOpen(false); }} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>{side}</aside>
      {open && <button className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <main className="main">
        <div className="top"><button className="iconbtn" aria-label="Open menu" onClick={() => setOpen(!open)}><Icon name="menu" /></button><b style={{ fontFamily: 'var(--serif)', fontSize: 20 }}>Tend</b><span className="demo" style={{ marginLeft: 'auto' }}>{label}</span></div>
        {children}
      </main>
    </div>
  );
}
