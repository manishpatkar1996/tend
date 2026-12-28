import Link from 'next/link';
import { getSession, DAYS } from '@/lib/session';
import { recentChats } from '@/lib/queries';
import { Icon } from './icon';
import { PersonaSwitch, ResetButton, SideFrame } from './shell-client';
import { NextDay } from './improve-client';
import { ThemeToggle } from './theme-toggle';

// The demo shows Sarah (an analyst) and Alex (her lead). Mike's work stays in the data as a teammate's.
const SWITCHER = ['sarah', 'alex'];

export async function AppShell({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  const chats = await recentChats(s.db, s.personaId);
  const side = (
    <>
      <div className="brand"><Icon name="leaf" /> Tend</div>
      <Link className="nav" href="/"><Icon name="home" /> Home</Link>
      <Link className="nav" href="/workflows"><Icon name="flow" /> Workflows</Link>
      <Link className="nav" href="/access"><Icon name="shield" /> Access</Link>
      {s.personaId === 'alex' && <Link className="nav" href="/adoption"><Icon name="chart" /> Adoption</Link>}
      <Link className="newchat" href="/chat"><Icon name="plus" /> New chat</Link>
      <div className="sideh">Recent chats</div>
      {chats.length ? chats.map((c) => <Link key={c.id} className="recent" href={`/chat/${c.id}`}>{c.title}</Link>) : <p className="demo" style={{ padding: '4px 10px' }}>No chats yet</p>}
      <div className="sidefoot">
        <PersonaSwitch current={s.personaId} personas={s.personas.filter((p) => SWITCHER.includes(p.id) || p.id === s.personaId).map((p) => ({ id: p.id, first: p.first, initials: p.initials }))} />
        <div className="story">
          <div className="demotag">Demo controls</div>
          <div className="row"><span>Demo day: <b>{DAYS[s.day]}</b></span><ResetButton /></div>
          <NextDay day={s.day} />
          <div className="row" style={{ marginTop: 6 }}><ThemeToggle /></div>
        </div>
      </div>
    </>
  );
  return <SideFrame side={side} label={`${s.persona.first}, ${DAYS[s.day]}`}>{children}</SideFrame>;
}
