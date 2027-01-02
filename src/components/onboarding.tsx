'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { finishOnboarding } from '@/app/actions';
import { Icon } from './icon';
import { CountUp } from './motion';

type Wf = { id: string; name: string; evidence: string; per: string; isNew: boolean; timeBefore: string | null; timeWith: string | null };
const STEPS = ['The idea', 'Connect', 'Your work', 'What Tend can do', 'It gets better'];
const SOURCES: [string, string, string][] = [['mail', 'Email', 'Outlook and the custodian statements inbox. Senders, subjects and attachments'], ['chat', 'Chats', 'Teams. Questions from the desk'], ['file', 'Documents', 'SharePoint. Statements, procedures and break reports you opened'], ['cal', 'Calendar', 'Recurring meetings and month-end close']];
/** What the scan read. The last count is her work as the lanes below show it (it was a fixed 6, so going back to setup after adding work said 6 above 7 tiles). */
const scanLines = (kinds: number): [string, string][] => [['214 emails', 'from 38 senders, 96 with statements attached'], ['61 chat threads', 'in Teams, mostly the trading desk'], ['20 days of statements', 'Northbridge and Halden, USD and EUR'], [`${kinds} ${kinds === 1 ? 'kind' : 'kinds'} of work`, 'that come back again and again']];
const SCAN_STEPS = 4;
const LANE: Record<string, string> = { nda: 'Daily', stmt: 'Daily', payq: 'Daily', notes: 'Weekly', accr: 'Monthly', lic: 'Now and then' };
const LANES = ['Daily', 'Weekly', 'Monthly', 'Now and then'];
const SPLIT: Record<string, [string, string]> = {
  nda: ['Matches every statement line to the ledger and explains each break', 'You review, and decide what to chase'],
  stmt: ['Compares the custodian\u2019s positions with the books and lists the differences', 'You check the differences and query the custodian'],
  payq: ['Finds the settlement and drafts the answer for the desk', 'You send it in Teams'],
};
const LOOP: [string, string][] = [['You correct a result', 'For example, Tend calls a $1,240 FX fee \u201ctiming\u201d. You change it and say why.'], ['Tend drafts a fix', 'Overnight it writes one rule: check for an FX fee before calling a break timing.'], ['It\u2019s re-tested', 'The fix runs on your saved answers. All still right.'], ['You accept', 'It goes live for everyone using the skill. Undo any time.']];

// How much of each workflow Tend does, and the time it took by hand versus with Tend (sample, from the last 30 days).
// The share of each workflow Tend does. The times come from the workflow itself, as its page shows them.
const SHARE: Record<string, number> = { nda: 80, stmt: 70, payq: 85 };
/** Most pieces of added work setup keeps (`saveSetup` in src/lib/setup.ts keeps the same number). */
const MAX_ADDED = 5;
const NEVER = ['Send', 'Approve', 'Pay', 'Clear a break', 'Move cash'];

/** The opening picture: four weeks of work, where the same jobs light up on the same days. */
function PatternGrid() {
  const days = 20; // four working weeks
  const rows: [string, (d: number) => boolean][] = [
    ['Cash statements', () => true],
    ['Desk questions', (d) => [0, 1, 3, 4, 6, 7, 8, 10, 12, 13, 15, 16, 18, 19].includes(d)],
    ['Position files', (d) => d % 5 !== 2],
    ['Aged breaks review', (d) => d % 5 === 4],
    ['Month-end tie-out', (d) => d === 19],
    ['Corporate actions', (d) => d === 6 || d === 14],
  ];
  const label = 'Four weeks of work: cash statements every day, desk questions most days, the aged breaks review every Friday, month-end tie-out on the last day';
  // Wide screens put each name beside its row. On a phone that shrinks the names to about 6 px, so the
  // narrow picture puts each name above its row of dots instead (CSS shows one of the two).
  const grid = (narrow: boolean) => {
    const cw = 22, rh = narrow ? 48 : 30, left = narrow ? 0 : 140, top = narrow ? 26 : 30, dotY = narrow ? 32 : 8;
    return (
      <svg className={'obviz obgrid ' + (narrow ? 'obgrid-narrow' : 'obgrid-wide')} viewBox={`0 0 ${left + days * cw + 8} ${rows.length * rh + top}`} role="img" aria-label={label}>
        {[0, 1, 2, 3].map((w) => <text key={w} x={left + w * 5 * cw + 2} y={narrow ? 15 : 12} className="obgw">Week {w + 1}</text>)}
        {rows.map(([name, on], r) => (
          <g key={name} style={{ animationDelay: `${300 + r * 140}ms` }} className="obgrow">
            <text x={narrow ? 2 : 0} y={top + r * rh + (narrow ? 16 : 12)} className="obgl">{name}</text>
            {Array.from({ length: days }, (_, d) => (
              <circle key={d} cx={left + d * cw + 9} cy={top + r * rh + dotY} r={on(d) ? 6 : 2.2} className={on(d) ? 'obgdot on' : 'obgdot'} style={{ animationDelay: `${400 + r * 140 + d * 28}ms` }} />
            ))}
          </g>
        ))}
      </svg>
    );
  };
  return <>{grid(false)}{grid(true)}</>;
}

/** The improvement loop as a ring: four steps, the current one lit. */
function LoopRing({ at }: { at: number }) {
  const R = 92, cx = 130, cy = 120;
  const pts = [0, 1, 2, 3].map((i) => { const a = -Math.PI / 2 + (i * Math.PI) / 2; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  const c = 2 * Math.PI * R;
  return (
    <svg className="obviz obring" viewBox="0 0 260 240" role="img" aria-label={`Step ${Math.min(at, 4)} of 4 in the improvement loop`}>
      <circle cx={cx} cy={cy} r={R} className="ringtrack" />
      <circle cx={cx} cy={cy} r={R} className="ringfill" strokeDasharray={`${(c * Math.min(at, 4)) / 4} ${c}`} transform={`rotate(-90 ${cx} ${cy})`} />
      {pts.map(([x, y], i) => <g key={i} className={'ringnode' + (i < at ? ' on' : '')}><circle cx={x} cy={y} r={15} /><text x={x} y={y + 4}>{i + 1}</text></g>)}
      <text x={cx} y={cy - 4} className="ringmid">{at >= 4 ? 'Live for' : 'Learning'}</text>
      <text x={cx} y={cy + 14} className="ringmid sm">{at >= 4 ? 'everyone' : 'from you'}</text>
    </svg>
  );
}

/** First run as a story in five beats: your work has a pattern, connect, see your work, what Tend can do, it gets better. */
export function Onboarding({ first, workflows, tryIt, spotted = [] }: { first: string; workflows: Wf[]; tryIt: { label: string; workflowId: string } | null; spotted?: { id: string; name: string }[] }) {
  const [step, setStep] = useState(0);
  const [scan, setScan] = useState(-1);
  const [keep, setKeep] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<string[]>([]);
  // Added work she unticked again (a typo, or second thoughts). It stays on screen to tick back, and isn't saved.
  const [dropped, setDropped] = useState<Record<string, boolean>>({});
  const [extra, setExtra] = useState('');
  const [addNote, setAddNote] = useState('');
  const [loop, setLoop] = useState(0);
  const [pending, start] = useTransition();
  const area = useRef<HTMLDivElement>(null);
  // Each step starts at the top: on a phone the last step's button sits far down the page.
  // The button that moved on is gone with its step, so focus goes to the new step's heading:
  // a keyboard user carries on from there instead of from the sidebar, and a screen reader reads where they are.
  const moved = useRef(false);
  useEffect(() => {
    area.current?.scrollTo({ top: 0 });
    if (moved.current) area.current?.querySelector<HTMLElement>('.obstage h1')?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    if (step !== 2 || scan >= SCAN_STEPS || scan < 0) return;
    const h = setTimeout(() => setScan((n) => n + 1), 600);
    return () => clearTimeout(h);
  }, [step, scan]);
  useEffect(() => {
    if (step !== 4 || loop >= LOOP.length) return;
    const h = setTimeout(() => setLoop((n) => n + 1), 900);
    return () => clearTimeout(h);
  }, [step, loop]);
  const revealed = scan >= SCAN_STEPS;
  const scanned = scanLines(workflows.length);
  const go = (n: number) => { moved.current = true; setStep(n); if (n === 2 && scan < 0) setScan(0); if (n === 4) setLoop(0); };
  // Work that comes now and then shows its real count, not a weekly rate.
  const often = (w: Wf, lane: string) => (lane === 'Now and then' ? w.evidence : w.per);
  // Skipping leaves setup unfinished, so Home keeps the card to pick it up later.
  const skip = <Link className="btn ghost" href="/">Skip for now</Link>;
  // Work typed in twice is added once, and work Tend already found isn't added again: it's ticked, and the line says so.
  // Work Tend spotted but she hasn't set up (Settlement instruction changes) isn't added as a second, empty workflow either.
  const kept = added.filter((a) => !dropped[a]);
  const full = kept.length >= MAX_ADDED;
  const addExtra = () => {
    const v = extra.trim().replace(/\s+/g, ' ');
    setExtra('');
    if (!v) return;
    const same = workflows.find((w) => w.name.toLowerCase() === v.toLowerCase());
    if (same) {
      setAddNote(keep[same.id] === false ? `${same.name} was already on your list, so it\u2019s ticked again.` : `${same.name} is already on your list.`);
      setKeep({ ...keep, [same.id]: true });
      return;
    }
    const seen = spotted.find((w) => w.name.toLowerCase() === v.toLowerCase());
    if (seen) { setAddNote(`Tend spotted ${seen.name} too. It\u2019s on your map as spotted work, and Workflows has a draft of its steps for you to set up.`); return; }
    const had = added.find((a) => a.toLowerCase() === v.toLowerCase());
    if (had) {
      if (dropped[had]) { setDropped({ ...dropped, [had]: false }); setAddNote(`${had} was already added, so it\u2019s ticked again.`); } else setAddNote(`${had} is already added.`);
      return;
    }
    if (!full) { setAdded([...added, v]); setAddNote(''); }
  };
  // Ticking added work back in can't take it past the five setup keeps.
  const toggleAdded = (a: string) => {
    if (dropped[a] && full) { setAddNote(`That\u2019s ${MAX_ADDED} added. Untick one to add ${a} back.`); return; }
    setDropped({ ...dropped, [a]: !dropped[a] });
    setAddNote('');
  };
  // Trying today's statement only makes sense while its work is still ticked as hers.
  const tryLabel = tryIt && keep[tryIt.workflowId] !== false ? tryIt.label : null;
  // The cards on "Tend can do part of it" are the ones still ticked, so the copy counts them.
  const fits = workflows.filter((w) => SPLIT[w.id] && keep[w.id] !== false);
  const fitsLine = fits.length === 0 ? 'You unticked the work Tend fits best. Tick it again in Your work to see what Tend would do, or carry on.' : `${fits.length === 1 ? 'The one' : fits.length === 2 ? 'The two' : 'The three'} that take${fits.length === 1 ? 's' : ''} you longest and fit${fits.length === 1 ? 's' : ''} best. Each starts the same way: Tend does the steps, you check once at the end.`;
  const finish = (then: 'home' | 'try') => start(() => finishOnboarding({ notMine: workflows.filter((w) => keep[w.id] === false).map((w) => w.id), added: kept, then }));
  return (
    <div className="scrollarea" ref={area}><div className="wrap wide onb">
      <nav className="obprog" aria-label="Setup steps">
        {STEPS.map((t, i) => (
          <button key={t} className={'obseg' + (i < step ? ' done' : i === step ? ' on' : '')} disabled={i >= step} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
            <span className="obbar"><i /></span><span className="obsl">{i < step ? <Icon name="check" /> : <b>{i + 1}</b>} {t}</span>
          </button>
        ))}
      </nav>

      <div className="obstage" key={step}>
        {step === 0 && <div className="obsplit2">
          <div className="obtext">
            <p className="kicker">Welcome to Tend, {first}</p>
            <h1 className="hello obbig" tabIndex={-1}>Most of your work has a pattern.</h1>
            <p className="sub">Tend learns it from your email, chats and tools, does the parts it can, and gets better every time you correct it. It never sends, approves or pays.</p>
            <div className="obacts"><button className="btn pri" onClick={() => go(1)}>Show me my work</button>{skip}</div>
          </div>
          <div className="obvisual"><PatternGrid /></div>
        </div>}

        {step === 1 && <div className="obsplit2">
          <div className="obtext">
            <h1 className="hello" tabIndex={-1}>Connect, read only</h1>
            <p className="sub">Tend reads the last 30 days to spot work that repeats. It starts read only, and only you see what it finds.</p>
            <div className="obnever"><span className="desc">Never, whatever you connect</span><div>{NEVER.map((n) => <span key={n} className="nevchip"><Icon name="lock" /> {n}</span>)}</div></div>
            <div className="obacts"><button className="btn pri" onClick={() => go(2)}>Look through my last 30 days</button>{skip}</div>
          </div>
          <div className="obvisual"><div className="obsources">{SOURCES.map(([ic, t, d], i) => (
            <div className="obsrc" key={t} style={{ animationDelay: `${i * 90}ms` }}><span className="obsic"><Icon name={ic} /></span><span><b>{t}</b><small>{d}</small></span><span className="pill"><Icon name="check" /> Read only</span></div>
          ))}</div></div>
        </div>}

        {step === 2 && <div>
          <h1 className="hello" tabIndex={-1}>{revealed ? 'Here\u2019s the work you do' : 'Reading your last 30 days\u2026'}</h1>
          {/* The scan finishes on its own; say so to a screen reader, whose focus is on the heading above. */}
          <p className="sronly" role="status">{revealed ? `Found ${workflows.length} kinds of work you do again and again. Untick anything that isn\u2019t yours.` : ''}</p>
          <div className="obscan" aria-hidden="true"><i style={{ width: `${(Math.max(0, scan) / SCAN_STEPS) * 100}%` }} /></div>
          <div className="obcount">{scanned.map(([a, b], i) => <div key={a} className={'obc' + (scan > i ? ' on' : '')}><b className="num">{scan > i ? <CountUp text={a} /> : a}</b><small>{b}</small></div>)}</div>
          {revealed && <>
            <p className="sub" style={{ marginTop: 18 }}>You do {workflows.length} kinds of work again and again. Untick anything that isn&rsquo;t yours, or add what&rsquo;s missing.</p>
            <div className="oblanes">{LANES.map((lane, li) => (
              <div className="oblane" key={lane}><span className="kicker">{lane}</span>
                {workflows.filter((w) => (LANE[w.id] ?? 'Now and then') === lane).map((w, i) => (
                  <label className={'obtile' + (keep[w.id] === false ? ' off' : '')} key={w.id} style={{ animationDelay: `${(li * 3 + i) * 90}ms` }}>
                    <input type="checkbox" checked={keep[w.id] !== false} onChange={() => setKeep({ ...keep, [w.id]: keep[w.id] === false })} />
                    <span><b>{w.name}</b><small>{often(w, lane)}</small></span>
                  </label>
                ))}
                {/* Added work is a real checkbox like the rest: it had no label, and couldn't be unticked, so a typo became a workflow. */}
                {lane === 'Now and then' && added.map((a) => (
                  <label className={'obtile' + (dropped[a] ? ' off' : '')} key={a}>
                    <input type="checkbox" checked={!dropped[a]} onChange={() => toggleAdded(a)} />
                    <span><b>{a}</b><small>Added by you</small></span>
                  </label>
                ))}
              </div>
            ))}</div>
            {full
              ? <p className="desc" role="status">That&rsquo;s {MAX_ADDED} added. Add more later from Workflows with Create a workflow.</p>
              : <form className="agentedit" onSubmit={(e) => { e.preventDefault(); addExtra(); }}><input placeholder="Something missing? e.g. the daily cash forecast for Treasury" value={extra} onChange={(e) => setExtra(e.target.value)} aria-label="Add work Tend missed" /><button className="btn" type="submit">Add</button></form>}
            <p className={addNote ? 'desc' : 'sronly'} role="status">{addNote}</p>
            <div className="obacts"><button className="btn pri" onClick={() => go(3)}>That&rsquo;s my work</button>{skip}</div>
          </>}
        </div>}

        {step === 3 && <div>
          <h1 className="hello" tabIndex={-1}>Tend can do part of it</h1>
          <p className="sub" style={{ maxWidth: '64ch' }}>{fitsLine}</p>
          <div className="obsplit">{fits.map((w, i) => {
            const share = SHARE[w.id] ?? 70;
            const [before, after] = [w.timeBefore, w.timeWith && !/^[\u2014-]$/.test(w.timeWith) ? w.timeWith : null];
            return (
              <section className="panel obcard" key={w.id} style={{ animationDelay: `${i * 110}ms` }}><h2>{w.name}</h2>
                <div className="obshare" role="img" aria-label={`Tend does about ${share}%, you do the rest`}><i className="t" style={{ flexGrow: share }}><span>Tend</span></i><i className="y" style={{ flexGrow: 100 - share }}><span>You</span></i></div>
                <div className="obrow"><span className="who tend">Tend</span><span>{SPLIT[w.id][0]}</span></div>
                <div className="obrow"><span className="who you">You</span><span>{SPLIT[w.id][1]}</span></div>
                {before && after && <p className="obtime"><s>{before}</s> <b>{after}</b> <span className="desc">each time, from your last 30 days</span></p>}
              </section>
            );
          })}</div>
          <div className="obacts"><button className="btn pri" onClick={() => go(4)}>See how it gets better</button>{skip}</div>
        </div>}

        {step === 4 && <div className="obsplit2">
          <div className="obtext">
            <h1 className="hello" tabIndex={-1}>It gets better</h1>
            <p className="sub">Your corrections are how the skills improve. Nobody writes a rule, and nothing changes until you accept.</p>
            <ol className="obloop2">{LOOP.map(([t, d], i) => <li key={t} className={i < loop ? 'on' : ''}><b>{t}</b><small>{d}</small></li>)}</ol>
            <p className="desc">Preferences change it for you only. Letting a workflow run on its own is earned, one workflow at a time.</p>
            <div className="obacts">
              <button className="btn pri" disabled={pending} onClick={() => finish('home')}>{pending ? 'Setting up\u2026' : 'Go to Home'}</button>
              {tryLabel && <button className="btn" disabled={pending} onClick={() => finish('try')}>{tryLabel}</button>}
            </div>
          </div>
          <div className="obvisual"><LoopRing at={loop} /></div>
        </div>}
      </div>
    </div></div>
  );
}
