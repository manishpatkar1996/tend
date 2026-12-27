'use client';
import { useEffect, useState, useTransition } from 'react';
import { finishOnboarding } from '@/app/actions';
import { Icon } from './icon';

type Wf = { id: string; name: string; evidence: string; per: string; isNew: boolean; steps: { name: string; kind: string; skill: string | null }[] };
const STEPS = ['Connect', 'Your work', 'Skills for each step', 'How it works'];
const SOURCES: [string, string, string][] = [['mail', 'Email', 'Outlook and the custodian statements inbox. Senders, subjects and attachments'], ['chat', 'Chats', 'Teams. Questions colleagues ask you'], ['file', 'Documents', 'SharePoint. Statements, procedures and break reports you opened'], ['cal', 'Calendar', 'Recurring meetings and month-end close']];
const SCAN: [string, string][] = [['286 emails', 'from 38 senders, 96 with statements attached'], ['41 chat threads', 'in Teams'], ['118 documents', 'statements, procedures and break reports'], ['6 workflows found', 'work you do again and again']];

/** First run: connect, see the work Tend found, the skills for each step, and three habits. */
export function Onboarding({ first, workflows }: { first: string; workflows: Wf[] }) {
  const [step, setStep] = useState(0);
  const [scan, setScan] = useState(0);
  const [keep, setKeep] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<string[]>([]);
  const [extra, setExtra] = useState('');
  const [pending, start] = useTransition();
  useEffect(() => {
    if (step !== 1) return;
    if (scan >= SCAN.length) { const h = setTimeout(() => setStep(2), 400); return () => clearTimeout(h); }
    const h = setTimeout(() => setScan((n) => n + 1), 650);
    return () => clearTimeout(h);
  }, [step, scan]);
  const vstep = step <= 1 ? 0 : step - 1;
  const kept = workflows.filter((w) => keep[w.id] !== false);
  return (
    <div className="scrollarea"><div className={'wrap' + (step === 3 ? ' wide' : '')}>
      <div className="obsteps">{STEPS.map((t, i) => <span key={t} className={'obs' + (i < vstep ? ' done' : i === vstep ? ' on' : '')}><i>{i < vstep ? <Icon name="check" /> : i + 1}</i>{t}</span>)}</div>
      {step === 0 && <div>
        <h1 className="hello">Welcome to Tend, {first}</h1>
        <p className="sub" style={{ maxWidth: '60ch' }}>Tend learns the work you do and sets up the skills that fit it. It starts by looking at your last 30 days.</p>
        <div className="list" style={{ marginTop: 22 }}>{SOURCES.map(([ic, t, d]) => <div className="lrow" key={t}><span className="t"><b><Icon name={ic} /> {t}</b><br /><small>{d}</small></span><span className="pill"><Icon name="check" /> Read only</span></div>)}</div>
        <p className="desc" style={{ marginTop: 10 }}>Tend reads metadata and subjects to spot recurring work. Nothing is stored as text, and only you see the results.</p>
        <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}><button className="btn pri" onClick={() => { setScan(0); setStep(1); }}>Look through my last 30 days</button><button className="btn" onClick={() => setStep(2)}>Skip, I&rsquo;ll describe my work</button></div>
      </div>}
      {step === 1 && <div>
        <h1 className="hello">Looking through your work&hellip;</h1>
        <div className="list" style={{ marginTop: 22 }}>{SCAN.map(([a, b], i) => <div className="lrow" key={a} style={scan > i ? undefined : { opacity: 0.35 }}><span className="t"><b>{a}</b><br /><small>{b}</small></span>{scan > i && <Icon name="check" />}</div>)}</div>
      </div>}
      {step === 2 && <div>
        <h1 className="hello">Here&rsquo;s the work you do</h1>
        <p className="sub">Found in your last 30 days. Untick anything that isn&rsquo;t yours, or add what&rsquo;s missing.</p>
        <div className="list" style={{ marginTop: 22 }}>
          {workflows.map((w) => <label className="lrow" key={w.id} style={{ cursor: 'pointer' }}><input type="checkbox" checked={keep[w.id] !== false} onChange={() => setKeep({ ...keep, [w.id]: keep[w.id] === false })} /><span className="t"><b>{w.name}</b>{w.isNew && <> <span className="pill">New this month</span></>}<br /><small>{w.evidence}</small></span><span className="desc">{w.per}</span></label>)}
          {added.map((a) => <div className="lrow" key={a}><input type="checkbox" checked readOnly /><span className="t"><b>{a}</b><br /><small>Added by you. Tend will learn its steps as you work</small></span><span className="desc">Added by you</span></div>)}
        </div>
        <div className="agentedit"><input placeholder="Something missing? e.g. settlement instruction changes" value={extra} onChange={(e) => setExtra(e.target.value)} aria-label="Add work Tend missed" /><button className="btn" onClick={() => { if (extra.trim()) { setAdded([...added, extra.trim()]); setExtra(''); } }}>Add</button></div>
        <div style={{ marginTop: 18 }}><button className="btn pri" onClick={() => setStep(3)}>That&rsquo;s my work</button></div>
      </div>}
      {step === 3 && <div>
        <h1 className="hello">Skills for your work</h1>
        <p className="sub" style={{ maxWidth: '70ch' }}>For each piece of your work, these are the skills that do its steps, picked from what other operations analysts use. You can change them any time in Workflows.</p>
        <div className="wflist">{kept.map((w) => <section className="wf" key={w.id}><div className="wfh"><span className="wfic"><Icon name="flow" /></span><div className="wft"><h3>{w.name}</h3><span className="desc">{w.evidence}</span></div></div>
          <div className="wfchain">{w.steps.map((st, i) => { const who = ({ tend: ['Tend', 'tend'], skill: ['Skill', 'skill'], you: ['You', 'you'] } as Record<string, [string, string]>)[st.kind] ?? ['No skill yet', 'gap']; return <span key={i} style={{ display: 'contents' }}>{i > 0 && <span className="wfarr"><Icon name="arrow" /></span>}<span className={'stc ' + who[1]}><span className={'who ' + who[1]}>{who[0]}</span><b>{st.name}</b><small>{st.skill ?? (st.kind === 'gap' ? 'Create or fork a skill' : '')}</small></span></span>; })}</div></section>)}</div>
        <div style={{ marginTop: 18, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><button className="btn pri" onClick={() => setStep(4)}>Set up my workflows</button></div>
      </div>}
      {step === 4 && <div>
        <h1 className="hello">How to work with it</h1>
        <p className="sub">Three habits. That&rsquo;s all.</p>
        <div className="cards" style={{ marginTop: 20 }}>
          {([['file', 'Start from your work', 'New statements and questions show up on Home with the right workflow picked. In any chat, press + or type @ to run a workflow or use one skill.'], ['flag', 'Correct it in place', 'Change a status or flag a line. When you accept, Tend suggests the fix: update the skill, or note what was missing.'], ['moon', 'Let it learn overnight', 'Each night Tend reads the day\u2019s corrections and suggests fixes in Things to improve. Nothing changes until you accept.']] as const).map(([ic, t, d]) => <div className="panel" key={t}><Icon name={ic} /><h3 style={{ margin: '6px 0' }}>{t}</h3><p className="desc">{d}</p></div>)}
        </div>
        <div style={{ marginTop: 18 }}><button className="btn pri" disabled={pending} onClick={() => start(() => finishOnboarding({ notMine: workflows.filter((w) => keep[w.id] === false).map((w) => w.id), added }))}>{pending ? 'Setting up\u2026' : 'Go to Home'}</button></div>
      </div>}
    </div></div>
  );
}
