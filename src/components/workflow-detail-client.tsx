'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { addWorkflowPref, deleteWorkflowPref, confirmFact, forgetFact } from '@/app/actions';
import { Icon } from './icon';
import { useKeepFocus } from './keep-focus';

const OUT: Record<string, [string, string]> = { good: ['Ran well', 'ok'], fixed: ['Needed a fix', 'warn'], issue: ['Open problem', 'bad'], wait: ['Needs you', 'wait'] };

export type RunRow = { id: number; title: string; when: string; auto: boolean; outcome: string; result: string; inputs: [number, number, string?] | null; steps: string[]; dur: string; why: string; cat: string | null; chatId: string | null };

export function RecentRuns({ runs, empty = 'No runs yet.' }: { runs: RunRow[]; empty?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section className="panel" aria-label="Recent runs"><h2>Recent runs</h2><p className="sub">Open one to see each step</p>
      {runs.length ? runs.map((r) => {
        const isOpen = open === r.id;
        const o = OUT[r.outcome] ?? OUT.good;
        return (
          <div className={'runitem' + (isOpen ? ' open' : '')} key={r.id}>
            <button className="runhead" onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen}>
              <span className={'dot ' + o[1]} /><span className="rt"><b>{r.title}</b><small>{[r.when + (r.auto ? ', on its own' : ''), r.result].filter((x) => x.trim()).join('. ')}</small></span><span className="desc" style={{ fontSize: 12.5 }}>{o[0]}</span>
            </button>
            {isOpen && (
              <div className="runbody">
                {r.inputs && <div className="kvrow"><span>Inputs</span><span>{r.inputs[0]} of {r.inputs[1]} found{r.inputs[2] ? '. ' + r.inputs[2] : ''}</span></div>}
                {r.steps.length > 0 && <div className="kvrow"><span>Steps</span><span>{r.steps.map((x, i) => <span className="stepline" key={i}><Icon name="check" /> {x}</span>)}</span></div>}
                {r.dur && <div className="kvrow"><span>Time</span><span>{r.dur}</span></div>}
                {r.why && <div className="kvrow"><span>What happened</span><span>{r.why}</span></div>}
                {r.chatId && <Link className="btn" style={{ marginTop: 8, justifySelf: 'start' }} href={`/chat/${r.chatId}`}>Open the chat</Link>}
              </div>
            )}
          </div>
        );
      }) : <p className="desc">{empty}</p>}
    </section>
  );
}

type Own = { id: number; text: string; source: string; when: string | null };
type SkillPref = { id: number; text: string; source: string; skill: string; learned: boolean; conflict: string | null };

export function PrefsPanel({ workflowId, own, skillPrefs }: { workflowId: string; own: Own[]; skillPrefs: SkillPref[] }) {
  const [pref, setPref] = useState('');
  const [pending, start] = useTransition();
  const add = () => { const t = pref.trim(); if (!t) return; start(async () => { await addWorkflowPref(workflowId, t); setPref(''); }); };
  const row = { padding: '9px 0', border: 0, borderBottom: '1px solid var(--line)' };
  const keep = useKeepFocus<HTMLElement>();
  return (
    <section ref={keep} className="panel" aria-label="How you like it done" style={pending ? { opacity: 0.7 } : undefined}><h2>How you like it done</h2><p className="sub">Your preferences for this workflow. Only you see them</p>
      {own.map((x) => (
        <div className="memi" style={row} key={'o' + x.id}><div>{x.text}<small>{x.source}{x.when ? ', ' + x.when : ''}</small></div><button className="btn ghost" disabled={pending} onClick={() => start(() => deleteWorkflowPref(x.id))} aria-label={`Delete “${x.text}”`}>Delete</button></div>
      ))}
      {skillPrefs.map((x) => (
        <div className="memi" style={row} key={'s' + x.id}>
          <div>{x.text}<small>For {x.skill}. {x.source}{x.learned ? '. Waiting for your OK' : ''}</small>{x.conflict && <small style={{ color: 'var(--amber)' }}>May conflict with “{x.conflict}” in What Tend knows. This one wins here.</small>}</div>
          {x.learned
            ? <button className="btn pri" disabled={pending} onClick={() => start(() => confirmFact(x.id))} aria-label={`Confirm “${x.text}”`}>Confirm</button>
            : <button className="btn ghost" disabled={pending} onClick={() => start(() => forgetFact(x.id))} aria-label={`Delete “${x.text}”`}>Delete</button>}
        </div>
      ))}
      {!own.length && !skillPrefs.length && <p className="desc">None yet. When you change results the same way a few times, Tend suggests a preference.</p>}
      <div className="agentedit" style={{ marginTop: 10 }}>
        <input id="wf-pref" placeholder="e.g. Show wires first" value={pref} onChange={(e) => setPref(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} aria-label="Add a preference" />
        <button className="btn" disabled={!pref.trim() || pending} onClick={add}>Add</button>
      </div>
    </section>
  );
}

export function ShareButton() {
  const [done, setDone] = useState(false);
  // The button gives way to what it did; focus goes there, not to the top of the page.
  const said = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (done) said.current?.focus(); }, [done]);
  if (done) return <span ref={said} tabIndex={-1} className="desc" role="status" style={{ fontSize: 13, maxWidth: '32ch' }}>Shared with Operations. Colleagues get the steps and skills, not your preferences.</span>;
  return <button className="btn" onClick={() => setDone(true)}><Icon name="users" /> Share with team</button>;
}
