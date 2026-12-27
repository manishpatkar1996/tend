'use client';
import { useState, useTransition } from 'react';
import { setTeamPick } from '@/app/actions';
import Link from 'next/link';

export type LogRow = { skill: string; sid: string; v: number; change: string; source: string; undone: boolean };

// Sample adoption figures for Operations, Legal and Compliance. All made up, from the prototype.
const FUNNELS: Record<string, { cov: string; rows: [string, number, string][] }> = {
  nda: { cov: '58%', rows: [['Eligible', 18, ''], ['Aware', 16, 'Two never saw it on Home'], ['Tried', 14, 'Unsure it was cleared for prime broker statements'], ['Got a result', 14, ''], ['Accepted', 12, 'Wrong rule on FX timing'], ['Came back within 7 days', 10, ''], ['Habit', 6, 'Few statements for three people']] },
  summarize: { cov: 'No task source yet', rows: [['Eligible', 63, ''], ['Aware', 52, 'Not featured outside Operations'], ['Tried', 41, ''], ['Got a result', 40, ''], ['Accepted', 26, 'Used for statements: wrong skill'], ['Came back within 7 days', 18, ''], ['Habit', 8, '']] },
  cashbreak: { cov: '71%', rows: [['Eligible', 24, ''], ['Aware', 23, ''], ['Tried', 22, ''], ['Got a result', 21, 'Missing custodian statement'], ['Accepted', 17, 'Wrong owner on two breaks, fixed in v1.5'], ['Came back within 7 days', 15, ''], ['Habit', 11, '']] },
};
const BEFORE_AFTER: Record<number, [string, string]> = { 4: ['76%', '81%'], 5: ['81%', '84%'], 6: ['84%', '85%'] };
const TABS: [string, string][] = [['overview', 'Overview'], ['funnel', 'Funnel'], ['quality', 'Quality and learning'], ['people', 'People and opportunities']];
const vs = (n: number) => `v1.${n}`;

function Bar({ v, max }: { v: number; max: number }) {
  return <span className="track"><i style={{ width: (v / max) * 100 + '%' }} /></span>;
}

export function AdoptionView({ initialTab, log, helped, skills, picks }: { initialTab?: string; log: LogRow[]; helped: number; skills: { id: string; name: string }[]; picks: Record<string, string> }) {
  const [tab, setTab] = useState(TABS.some(([k]) => k === initialTab) ? initialTab! : 'overview');
  const [skill, setSkill] = useState('nda');
  const [feed, setFeed] = useState<Record<string, string>>({ Operations: '', Legal: '', Compliance: '', ...picks });
  const [saving, startSave] = useTransition();
  const [saved, setSaved] = useState('');
  const F = FUNNELS[skill];
  const max = F.rows[0][1];
  const undone = log.filter((l) => l.undone).length;
  return (
    <div className="scrollarea"><div className="wrap wide">
      <div className="pagehead"><h1>Adoption</h1><span className="desc">Operations, Legal and Compliance. Sample data; definitions in the Metrics tab of the spec.</span></div>
      <div className="tabs" role="tablist" style={{ marginTop: 0 }}>
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'overview' && (
        <div className="homegrid" style={{ marginTop: 0 }}>
          <div className="stats">
            <div className="stat"><b>58%</b><span>Of Operations’ cash statements were matched with a skill (coverage), up from 31% a month ago</span></div>
            <div className="stat"><b>41 of 63</b><span>Eligible people used a skill this week</span></div>
            <div className="stat"><b>{log.length}</b><span>Skill changes this week, {undone} undone, all checked</span></div>
          </div>
          <div className="dgrid">
            <section className="panel" aria-label="Coverage by team"><h2>Coverage by team</h2><p className="sub">Share of eligible tasks done with a skill</p>
              {([['Compliance: pre-clearance', 72], ['Operations: aged breaks', 71], ['Operations: cash breaks', 58], ['Operations: position breaks', 22]] as [string, number][]).map(([k, v]) => <div className="frow" style={{ marginBottom: 8 }} key={k}><span>{k}</span><Bar v={v} max={100} /><span className="n">{v}%</span></div>)}
            </section>
            <section className="panel" aria-label="Outcomes"><h2>Outcomes</h2><p className="sub">One measure per function, median this month versus before</p>
              <table><thead><tr><th>Function</th><th>Measure</th><th>Now</th><th>Before</th></tr></thead><tbody>
                <tr><td>Operations</td><td>Statement in to breaks cleared</td><td className="up">2.1 hours</td><td>5.5 hours</td></tr>
                <tr><td>Compliance</td><td>Pre-clearance request to answer</td><td className="up">6 min</td><td>2.1 h</td></tr>
                <tr><td>Operations</td><td>Cash break opened to resolved</td><td className="up">5.2 h</td><td>7.9 h</td></tr>
              </tbody></table>
            </section>
          </div>
        </div>
      )}

      {tab === 'funnel' && (
        <div className="dgrid">
          <section className="panel span2" aria-label="Where people stall"><h2>Where people stall</h2><p className="sub">This week, by skill, with the main reason at each drop</p>
            <div className="skillsel">{([['nda', 'Match and explain cash breaks'], ['summarize', 'Summarize a document'], ['cashbreak', 'Review aged breaks']] as [string, string][]).map(([k, l]) => <button key={k} className={skill === k ? 'on' : ''} aria-pressed={skill === k} onClick={() => setSkill(k)}>{l}</button>)}</div>
            <div className="funnel">{F.rows.map(([k, v, why], i) => (
              <div className="frow" key={k}><span>{k}{why && <small>{why}</small>}</span><Bar v={v} max={max} /><span className="n">{v}{i > 0 && <small>{Math.round((v / F.rows[i - 1][1]) * 100)}%</small>}</span></div>
            ))}</div>
            <p className="desc" style={{ marginTop: 12 }}>Coverage: <b>{F.cov}</b> of the matching tasks people received.</p>
          </section>
          <section className="panel span2" aria-label="Return rate by first-use week"><h2>Return rate by first-use week</h2><p className="sub">Match and explain cash breaks</p>
            <table><thead><tr><th>First used</th><th>People</th><th>Came back in week 2</th><th>Habit by week 4</th></tr></thead><tbody>
              {[['1 Dec', 6, '67%', '50%'], ['8 Dec', 5, '80%', '40%'], ['15 Dec', 7, '71%', 'Too early'], ['22 Dec', 4, 'Too early', 'Too early']].map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}
            </tbody></table>
          </section>
        </div>
      )}

      {tab === 'quality' && (
        <div className="homegrid" style={{ marginTop: 0 }}>
          <div className="stats">
            <div className="stat"><b>14 h</b><span>Median from first flag to an applied fix</span></div>
            <div className="stat"><b>64%</b><span>Of skill-gap signals fixed within 7 days</span></div>
            <div className="stat"><b>88%</b><span>Judge verdicts that match the expert-checked set</span></div>
          </div>
          <div className="dgrid">
            <section className="panel" aria-label="Why answers were not right"><h2>Why answers were not right</h2><p className="sub">All skills, this week</p>
              {([['Missing context', 14, 'Fixed by checklists and tips'], ['Skill gap', 9, 'Fixed overnight'], ['Wrong skill', 7, 'Sharpen descriptions'], ['Preference', 6, 'Saved to memory'], ['Quality', 2, 'Caught by quote checks']] as [string, number, string][]).map(([k, v, h]) => <div className="frow" style={{ marginBottom: 8 }} key={k}><span>{k}<small>{h}</small></span><Bar v={v} max={14} /><span className="n">{v}</span></div>)}
            </section>
            <section className="panel" aria-label="The fix loop"><h2>The fix loop</h2><p className="sub">Changes proposed this week</p>
              {([['Applied after checks', log.length - undone], ['Held by checks or approval', 1], ['Undone within 7 days', undone]] as [string, number][]).map(([k, v]) => <div className="frow" style={{ marginBottom: 8 }} key={k}><span>{k}</span><Bar v={v} max={Math.max(3, log.length)} /><span className="n">{v}</span></div>)}
            </section>
            <section className="panel span2" aria-label="What the skills learned"><h2>What the skills learned</h2><p className="sub">Every change, its source, and the accept rate in the week before and after</p>
              <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Skill</th><th>Version</th><th>Change</th><th>Source</th><th>Before / after</th><th></th></tr></thead><tbody>
                {log.map((l) => (
                  <tr key={l.sid + l.v} style={l.undone ? { opacity: 0.5 } : undefined}>
                    <td>{l.skill}</td><td>{vs(l.v)}</td><td>{l.change}</td><td>{l.source}</td>
                    <td>{l.sid === 'nda' && BEFORE_AFTER[l.v] ? <>{BEFORE_AFTER[l.v][0]} / <span className="up">{BEFORE_AFTER[l.v][1]}</span></> : l.sid === 'cashbreak' ? <>77% / <span className="up">80%</span></> : 'Too early'}</td>
                    <td>{l.undone ? 'Undone' : ''}</td>
                  </tr>
                ))}
              </tbody></table></div>
              {log.length <= 1 && <p className="note" style={{ marginTop: 8 }}>Run the story as Sarah (Monday and Tuesday, then Run overnight) to see changes appear here.</p>}
            </section>
          </div>
        </div>
      )}

      {tab === 'people' && (
        <div className="dgrid">
          <section className="panel" aria-label="Champions"><h2>Champions</h2><p className="sub">Whose fixes and skills helped the most people</p>
            <table><tbody>
              <tr><td>Sarah Chen</td><td>{Math.max(helped, 1)} colleague{Math.max(helped, 1) === 1 ? '' : 's'} helped by her fixes; 14 runs</td></tr>
              <tr><td>Priya Nair</td><td>Created Match position breaks; used by 6 people</td></tr>
              <tr><td>Tom Becker (Ops)</td><td>4 fixes to Explain a cash break</td></tr>
            </tbody></table>
          </section>
          <section className="panel" aria-label="Tried once, didn’t return"><h2>Tried once, didn’t return</h2><p className="sub">Names shown because everyone here is made up</p>
            <table><tbody>
              <tr><td>Jordan Lee</td><td>Summarize a document. Last reason: wrong skill</td></tr>
              <tr><td>Ana Ruiz</td><td>Match and explain cash breaks. Didn’t know which ledger account to pick</td></tr>
              <tr><td>Ben Okafor</td><td>Explain a cash break. Left after 40 seconds</td></tr>
            </tbody></table>
          </section>
          <section className="panel" aria-label="Where the pull is"><h2>Where the pull is</h2><p className="sub">Repeated asks with no skill, and tasks with low coverage</p>
            <table><tbody>
              <tr><td>“Match this corporate action”</td><td>6 asks by 4 people. <Link className="btn" href="/skills/new?fork=nda">Fork a skill</Link></td></tr>
              <tr><td>“Explain this failed trade”</td><td>4 asks by 2 people</td></tr>
              <tr><td>Position breaks (Operations)</td><td>22% coverage; skill exists but few know it</td></tr>
            </tbody></table>
          </section>
          <section className="panel" aria-label="Core AI picks"><h2>Core AI picks</h2><p className="sub">Featured on Home for each team. Sarah and Mike are in Operations.</p>
            <div style={{ display: 'grid', gap: 10 }}>{Object.keys(feed).map((team) => (
              <label style={{ display: 'grid', gap: 4 }} key={team}><span className="desc">{team}{saved === team && !saving && <span className="pill" style={{ marginLeft: 8 }}>Saved</span>}</span>
                <select id={'feed-' + team} className="search" value={feed[team]} disabled={saving} onChange={(e) => { const v = e.target.value; setFeed({ ...feed, [team]: v }); setSaved(''); startSave(async () => { await setTeamPick(team, v); setSaved(team); }); }}><option value="">Nothing featured</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </label>
            ))}</div>
          </section>
        </div>
      )}
    </div></div>
  );
}
