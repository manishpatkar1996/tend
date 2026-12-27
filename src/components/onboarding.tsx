'use client';
import { useEffect, useState, useTransition } from 'react';
import { finishOnboarding } from '@/app/actions';
import { Icon } from './icon';
import { DotField } from './dot-field';

type Wf = { id: string; name: string; evidence: string; per: string; isNew: boolean; steps: { name: string; kind: string; skill: string | null }[] };
const STEPS = ['The idea', 'Connect', 'Your work', 'What Tend can do', 'It gets better'];
const SOURCES: [string, string, string][] = [['mail', 'Email', 'Outlook and the custodian statements inbox. Senders, subjects and attachments'], ['chat', 'Chats', 'Teams. Questions from the desk'], ['file', 'Documents', 'SharePoint. Statements, procedures and break reports you opened'], ['cal', 'Calendar', 'Recurring meetings and month-end close']];
const SCAN: [string, string][] = [['214 emails', 'from 38 senders, 96 with statements attached'], ['61 chat threads', 'in Teams, mostly the trading desk'], ['20 days of statements', 'Northbridge and Halden, USD and EUR'], ['6 kinds of work', 'that come back again and again']];
const LANE: Record<string, string> = { nda: 'Daily', stmt: 'Daily', payq: 'Daily', notes: 'Weekly', accr: 'Monthly', lic: 'Now and then' };
const LANES = ['Daily', 'Weekly', 'Monthly', 'Now and then'];
const SPLIT: Record<string, [string, string]> = {
  nda: ['Matches every statement line to the ledger and explains each break', 'You review, and decide what to chase'],
  stmt: ['Compares the custodian\u2019s positions with the books and lists the differences', 'You check the differences and query the custodian'],
  payq: ['Finds the settlement and drafts the answer for the desk', 'You send it in Teams'],
};
const LOOP: [string, string][] = [['You correct a result', 'Tuesday: Tend called a $1,240 FX fee \u201ctiming\u201d. You change it and say why.'], ['Tend drafts a fix', 'Overnight it writes one rule: check for an FX fee before calling a break timing.'], ['It\u2019s re-tested', 'The fix runs on your saved answers. All still right.'], ['You accept', 'It goes live for everyone using the skill. Undo any time.']];

/** First run as a story in five beats: your work has a pattern, connect, see your work, what Tend can do, it gets better. */
export function Onboarding({ first, workflows }: { first: string; workflows: Wf[] }) {
  const [step, setStep] = useState(0);
  const [scan, setScan] = useState(-1);
  const [keep, setKeep] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<string[]>([]);
  const [extra, setExtra] = useState('');
  const [loop, setLoop] = useState(0);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (step !== 2 || scan >= SCAN.length || scan < 0) return;
    const h = setTimeout(() => setScan((n) => n + 1), 600);
    return () => clearTimeout(h);
  }, [step, scan]);
  useEffect(() => {
    if (step !== 4 || loop >= LOOP.length) return;
    const h = setTimeout(() => setLoop((n) => n + 1), 900);
    return () => clearTimeout(h);
  }, [step, loop]);
  const revealed = scan >= SCAN.length;
  const finish = (then: 'home' | 'try') => start(() => finishOnboarding({ notMine: workflows.filter((w) => keep[w.id] === false).map((w) => w.id), added, then }));
  return (
    <div className="scrollarea"><div className="wrap wide">
      <div className="obsteps">{STEPS.map((t, i) => <span key={t} className={'obs' + (i < step ? ' done' : i === step ? ' on' : '')}><i>{i < step ? <Icon name="check" /> : i + 1}</i>{t}</span>)}</div>
      {step === 0 && <div className="obidea">
        <DotField gap={16} accents={30} from="edges" />
        <p className="kicker">Welcome to Tend, {first}</p>
        <h1 className="hello obbig">Most of your work has a pattern.</h1>
        <p className="sub" style={{ maxWidth: '58ch' }}>Tend learns it from your email, chats and tools, does the parts it can, and gets better every time you correct it. It never sends, approves or pays.</p>
        <div style={{ display: 'flex', gap: 8, marginTop: 22, flexWrap: 'wrap' }}><button className="btn pri" onClick={() => setStep(1)}>Show me my work</button><button className="btn ghost" onClick={() => finish('home')}>Skip for now</button></div>
      </div>}
      {step === 1 && <div>
        <h1 className="hello">Connect, read only</h1>
        <p className="sub" style={{ maxWidth: '60ch' }}>Tend reads the last 30 days to spot work that repeats. It starts read only, and only you see what it finds.</p>
        <div className="list" style={{ marginTop: 22 }}>{SOURCES.map(([ic, t, d]) => <div className="lrow" key={t}><span className="t"><b><Icon name={ic} /> {t}</b><br /><small>{d}</small></span><span className="pill"><Icon name="check" /> Read only</span></div>)}</div>
        <p className="desc" style={{ marginTop: 10 }}>Never: send, approve, pay, clear a break or move cash.</p>
        <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}><button className="btn pri" onClick={() => { setScan(0); setStep(2); }}>Look through my last 30 days</button></div>
      </div>}
      {step === 2 && <div>
        <h1 className="hello">{revealed ? 'Here\u2019s the work you do' : 'Reading your last 30 days\u2026'}</h1>
        <div className="obcount">{SCAN.map(([a, b], i) => <div key={a} className={'obc' + (scan > i ? ' on' : '')}><b className="num">{a}</b><small>{b}</small></div>)}</div>
        {revealed && <>
          <p className="sub" style={{ marginTop: 18 }}>You do {workflows.length} kinds of work again and again. Untick anything that isn&rsquo;t yours, or add what&rsquo;s missing.</p>
          <div className="oblanes">{LANES.map((lane, li) => (
            <div className="oblane" key={lane}><span className="kicker">{lane}</span>
              {workflows.filter((w) => (LANE[w.id] ?? 'Now and then') === lane).map((w, i) => (
                <label className={'obtile' + (keep[w.id] === false ? ' off' : '')} key={w.id} style={{ animationDelay: `${(li * 3 + i) * 90}ms` }}>
                  <input type="checkbox" checked={keep[w.id] !== false} onChange={() => setKeep({ ...keep, [w.id]: keep[w.id] === false })} />
                  <span><b>{w.name}</b><small>{w.per}</small></span>
                </label>
              ))}
              {lane === 'Now and then' && added.map((a) => <div className="obtile" key={a}><input type="checkbox" checked readOnly /><span><b>{a}</b><small>Added by you</small></span></div>)}
            </div>
          ))}</div>
          <div className="agentedit"><input placeholder="Something missing? e.g. settlement instruction changes" value={extra} onChange={(e) => setExtra(e.target.value)} aria-label="Add work Tend missed" /><button className="btn" onClick={() => { if (extra.trim()) { setAdded([...added, extra.trim()]); setExtra(''); } }}>Add</button></div>
          <div style={{ marginTop: 18 }}><button className="btn pri" onClick={() => setStep(3)}>That&rsquo;s my work</button></div>
        </>}
      </div>}
      {step === 3 && <div>
        <h1 className="hello">Tend can do part of it</h1>
        <p className="sub" style={{ maxWidth: '64ch' }}>The three that take you longest and fit best. Each starts the same way: Tend does the steps, you check once at the end.</p>
        <div className="obsplit">{workflows.filter((w) => SPLIT[w.id] && keep[w.id] !== false).map((w) => (
          <section className="panel" key={w.id}><h3>{w.name}</h3>
            <div className="obrow"><span className="who tend">Tend</span><span>{SPLIT[w.id][0]}</span></div>
            <div className="obrow"><span className="who you">You</span><span>{SPLIT[w.id][1]}</span></div>
          </section>
        ))}</div>
        <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}><button className="btn pri" onClick={() => setStep(4)}>Set up my workflows</button></div>
      </div>}
      {step === 4 && <div>
        <h1 className="hello">It gets better</h1>
        <p className="sub" style={{ maxWidth: '64ch' }}>Your corrections are how the skills improve. Nobody writes a rule, and nothing changes until you accept.</p>
        <div className="obloop">{LOOP.map(([t, d], i) => <div key={t} className={'obl' + (i < loop ? ' on' : '')}><span className="obln">{i + 1}</span><b>{t}</b><small>{d}</small></div>)}</div>
        <p className="desc" style={{ marginTop: 14 }}>Preferences change it for you only. Letting a workflow run on its own is earned, one workflow at a time.</p>
        <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn pri" disabled={pending} onClick={() => finish('home')}>{pending ? 'Setting up\u2026' : 'Go to Home'}</button>
          <button className="btn" disabled={pending} onClick={() => finish('try')}>Try this morning&rsquo;s statement</button>
        </div>
      </div>}
    </div></div>
  );
}
