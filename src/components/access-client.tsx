'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { confirmFact, forgetFact, clearRightNow, setAccess, forgetMemory } from '@/app/actions';
import { wfPath } from '@/lib/slugs';
import { tabKeys, useTabInView } from './tab-keys';
import { useKeepFocus } from './keep-focus';

export type Fact = { id: number; text: string; source: string; when: string | null; used: number | null; expires: string | null; conflict: string | null; learned: boolean };
export type ActivityRow = [string, string, string, string];

const ACCESS: [string, string, string][] = [
  ['outlook', 'Outlook', 'Your mail and the custodian statements inbox. Read and draft, never send'],
  ['teams', 'Teams', 'Messages that mention you. Read only'],
  ['sharepoint', 'SharePoint', 'Procedures and break reports. Read only'],
  ['coupa', 'Fund ledger', 'Fund A cash and positions. Read only'],
  ['erp', 'Settlements', 'Settlement records and custodian confirmations. Read only'],
  ['cal', 'Calendar', 'Your meetings and the close checklist'],
];

function Row({ x, pending, start }: { x: Fact; pending: boolean; start: (fn: () => Promise<void>) => void }) {
  return (
    <div className="memi" data-fact={x.id}>
      <div>{x.text}<small>{x.source}{x.when ? ', ' + x.when : ''}{x.used != null ? `. Used in ${x.used} answer${x.used === 1 ? '' : 's'} this month` : ''}{x.expires ? '. ' + x.expires : ''}</small>
        {x.conflict && <small style={{ color: 'var(--amber)' }}>A workflow preference says “{x.conflict}”. That one wins inside the workflow.</small>}</div>
      <span style={{ display: 'flex', gap: 6, alignItems: 'start' }}>
        {x.learned && <button className="btn pri" disabled={pending} onClick={() => start(() => confirmFact(x.id))} aria-label={`Confirm “${x.text}”`}>Confirm</button>}
        <button className="btn ghost" disabled={pending} onClick={() => start(() => forgetFact(x.id))} aria-label={`Delete “${x.text}”`}>Delete</button>
      </span>
    </div>
  );
}

export type Stage = { id: string; name: string; stage: 'With you' | 'On its own' | 'Draft'; sources: string[] };

export function AccessView({ stages, memories, work, everywhere, rightNow, workflows, access, activity }: { stages: Stage[]; memories: { mode: 'mem0' | 'local'; items: { id: string; text: string; createdAt: string | null; categories?: string[] }[]; failed: boolean }; work: Fact[]; everywhere: Fact[]; rightNow: Fact[]; workflows: { id: string; name: string; prefs: number }[]; access: Record<string, boolean>; activity: ActivityRow[] }) {
  const initial = useSearchParams().get('tab');
  const [tab, setTab] = useState(initial && ['connections', 'permissions', 'knows', 'activity'].includes(initial) ? initial : 'connections');
  const tabRow = useTabInView(tab);
  // Delete, Confirm and Clear take their row away; a keyboard user stays in the list.
  const keep = useKeepFocus<HTMLDivElement>();
  const [pending, startT] = useTransition();
  const start = (fn: () => Promise<void>) => startT(fn);
  const pend = [...work, ...everywhere, ...rightNow].filter((x) => x.learned);
  const empty = (t: string) => <div className="memi"><span className="desc">{t}</span></div>;
  return (
    <div className="scrollarea"><div className="wrap" ref={keep} style={pending ? { opacity: 0.8 } : undefined}>
      <div className="pagehead"><h1>Access</h1></div>
      <p className="sub" style={{ maxWidth: '66ch' }}>What Tend can see, what it may do, and what it has done. It reads and drafts; it never sends, approves or pays.</p>
      <div className="callout" style={{ marginTop: 12, maxWidth: '72ch' }}><b>Only you can give Tend work</b><span>Colleagues can use workflows you share, never your preferences or what Tend knows about you.</span></div>
      <div className="tabs" role="tablist" ref={tabRow} onKeyDown={tabKeys}>
        {[['connections', 'Connections'], ['permissions', 'Permissions'], ['knows', 'What Tend knows'], ['activity', 'Activity']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'knows' && (
        <div className="homegrid" style={{ marginTop: 0 }}>
          {pend.length > 0 && <section className="panel" style={{ borderColor: 'var(--amber)' }}><h2>Waiting for your OK</h2>{pend.map((x) => <Row key={x.id} x={x} pending={pending} start={start} />)}</section>}
          <section className="sec" aria-label="About you and your work"><h2>About you and your work</h2><p className="desc" style={{ margin: '-6px 0 10px' }}>Role, team, who you work with, your limits</p>
            <div className="list mem">{work.length ? work.map((x) => <Row key={x.id} x={x} pending={pending} start={start} />) : empty('Nothing yet.')}</div></section>
          <section className="sec" aria-label="How you like things, everywhere"><h2>How you like things, everywhere</h2><p className="desc" style={{ margin: '-6px 0 10px' }}>Your general style. Workflow preferences can override these</p>
            <div className="list mem">{everywhere.length ? everywhere.map((x) => <Row key={x.id} x={x} pending={pending} start={start} />) : empty('Nothing yet.')}</div></section>
          <section className="sec" aria-label="Right now">
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}><h2>Right now</h2>{rightNow.length > 0 && <button className="btn ghost" style={{ marginLeft: 'auto' }} disabled={pending} onClick={() => start(() => clearRightNow())}>Clear</button>}</div>
            <p className="desc" style={{ margin: '-6px 0 10px' }}>What you’re in the middle of. Clears after 30 days</p>
            <div className="list mem">{rightNow.length ? rightNow.map((x) => <Row key={x.id} x={x} pending={pending} start={start} />) : empty('Nothing right now.')}</div></section>
          <section className="sec" aria-label="Remembered from your chats">
            <h2>Remembered from your chats</h2>
            <p className="desc" style={{ margin: '-6px 0 10px' }}>{memories.mode === 'mem0' ? 'Picked up by Mem0 from what you say in chats and how you correct checks, or saved when you ask Tend to remember something. Account numbers and amounts are removed before anything is sent.' : 'Kept on this server only (Mem0 isn\u2019t connected). Picked up from what you say in chats and how you correct checks, or saved when you ask Tend to remember something.'}</p>
            <div className="list mem">{memories.failed ? empty('Couldn\u2019t reach Mem0 just now. Try again in a moment.') : memories.items.length ? memories.items.map((x) => (
              <div className="lrow" key={x.id}><span className="t">{x.text}<br /><small>{[memories.mode === 'mem0' ? 'Mem0' : 'This server', x.categories?.join(', '), x.createdAt ? new Date(x.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) : null].filter(Boolean).join(' \u00b7 ')}</small></span>
                <button className="btn ghost" disabled={pending} onClick={() => start(() => forgetMemory(x.id))} aria-label={`Delete memory \u201c${x.text}\u201d`}>Delete</button></div>
            )) : empty('Nothing yet. Tell Tend how you work in a chat, or say \u201cremember that\u2026\u201d.')}</div>
          </section>
          <section className="sec" aria-label="Preferences in your workflows"><h2>Preferences in your workflows</h2>
            <div className="list">{workflows.map((w) => (
              <Link key={w.id} className="lrow" style={{ width: '100%', textAlign: 'left', borderBottom: '1px solid var(--line)' }} href={wfPath(w.id)}><span className="t"><b>{w.name}</b><br /><small>{w.prefs} preference{w.prefs === 1 ? '' : 's'}</small></span><span className="desc">Open</span></Link>
            ))}</div></section>
          <div className="callout warn"><b>Never stored</b><span>Document text, account numbers, statement amounts, anything that could be material non-public information, and facts about other people beyond the names you work with.</span></div>
        </div>
      )}

      {tab === 'connections' && (
        <div style={{ marginTop: 4 }}>
          <div className="list">{ACCESS.map(([k, name, what]) => (
            <div className="lrow" key={k} data-connection={k}><span className="t"><b>{name}</b><br /><small>{what}</small>{stages.some((w) => w.sources.includes(k)) && <><br /><small>Used by {stages.filter((w) => w.sources.includes(k)).map((w) => w.name).join(', ')}</small></>}</span>
              <button className={'switch' + (access[k] ? ' on' : '')} role="switch" aria-checked={!!access[k]} aria-label={name} aria-busy={pending || undefined} onClick={() => { if (!pending) start(() => setAccess(k, !access[k])); }}><i></i> {access[k] ? 'On' : 'Off'}</button></div>
          ))}</div>
        </div>
      )}

      {tab === 'permissions' && (
        <div style={{ marginTop: 4 }} aria-label="Permissions" role="region">
          <div className="levels">
            {([['Read', 'Statements, the ledger, your mail and chats you connected', 'on'], ['Draft', 'Matches, explanations and custodian queries for you to check and send', 'on'], ['Never', 'Send, approve, pay, clear a break, move cash or change settlement instructions. Fixed: nobody can turn this on', 'never']] as const).map(([l, d, c]) => (
              <div className={'level ' + c} key={l}><b>{l}</b><span>{d}</span></div>
            ))}
          </div>
          <h2 style={{ margin: '22px 0 8px' }}>Each workflow</h2>
          <div className="list">{stages.map((w) => (
            <Link key={w.id} className="lrow" href={wfPath(w.id)} data-stage={w.id}><span className="t"><b>{w.name}</b><br /><small>{w.stage === 'On its own' ? 'Runs when work arrives. You still review and clear every break.' : w.stage === 'Draft' ? 'Not on yet: it has a step with no skill.' : 'Runs when you start it. You review the result.'}</small></span><span className={'pill' + (w.stage === 'On its own' ? ' on' : '')}>{w.stage}</span></Link>
          ))}</div>
          <p className="desc" style={{ marginTop: 10 }}>A workflow can run on its own once 95% of its last 20 runs were accepted as is, with no missed breaks in 14 days.</p>
        </div>
      )}

      {tab === 'activity' && (
        <div style={{ marginTop: 4 }}>
          <p className="desc" style={{ marginBottom: 10 }}>Everything Tend did, newest first. Kept for audit.</p>
          <div className="list">{activity.map(([d, t, what, where], i) => <div className="lrow" key={i}><span className="desc" style={{ width: 84, flex: 'none' }}>{d} {t}</span><span className="t">{what}</span><span className="pill">{where}</span></div>)}</div>
        </div>
      )}
    </div></div>
  );
}
