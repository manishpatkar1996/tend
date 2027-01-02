'use client';
import { useState, useTransition } from 'react';
import { setTeamPick } from '@/app/actions';
import Link from 'next/link';
import { Spark, Heat, Funnel, Ladder, Dumbbell, Bars } from './adoption-charts';
import { MEASURES } from '@/lib/adoption-measures';
import { share, plural, lanternOpensLine, lanternActionsLine, lanternByHandNote, howToTopicRows, RUN_FEEDBACK_QUESTION } from '@/lib/stats';
import { skillPath } from '@/lib/slugs';
import { tabKeys, useTabInView } from './tab-keys';

export type LogRow = { skill: string; sid: string; v: number; change: string; source: string; undone: boolean; note: string | null };
export type LiveStats = { runs: number; reviewed: number; accepted: number; waitingReview: number; stopped: number; answers: { accepted: number; notRight: number; decided: number; waiting: number }; feedback: { yes: number; total: number; notYes: string }; lantern: { opens: Record<string, number>; actions: Record<string, number>; helpful: number; notHelpful: number; resolved: number; stuck: number; stillOpen: number; topics: Record<string, number>; topicHelp: Record<string, { yes: number; no: number }>; byHand: Record<string, number> }; replies: number; cacheRead: number; inputTokens: number };

const WEEKS = ['3 Nov', '10 Nov', '17 Nov', '24 Nov', '1 Dec', '8 Dec', '15 Dec', '22 Dec'];
const KPIS: { label: string; now: string; delta: string; series: number[]; note: string }[] = [
  { label: 'Active people', now: '41 of 63', delta: '+3 this week', series: [9, 14, 19, 24, 28, 33, 38, 41], note: 'Ran a skill to a result this week' },
  { label: 'Coverage', now: '58%', delta: '+6 pts', series: [12, 18, 24, 31, 38, 45, 52, 58], note: 'Eligible tasks done with a skill, accepted' },
  { label: 'Accepted as is', now: '85%', delta: '+1 pt', series: [71, 74, 76, 78, 80, 81, 84, 85], note: 'Results accepted without edits' },
  { label: 'Hours back', now: '53 h', delta: '+7 h', series: [6, 11, 17, 24, 31, 38, 46, 53], note: 'Median handle time saved, this week' },
];
const COVERAGE: [string, (number | null)[]][] = [
  ['Daily cash breaks', [10, 16, 24, 31, 39, 46, 52, 58]],
  ['Weekly aged breaks', [0, 22, 30, 41, 52, 60, 66, 71]],
  ['Position breaks', [null, null, 4, 8, 11, 15, 19, 22]],
  ['Pre-clearance (Compliance)', [30, 38, 45, 52, 58, 63, 69, 72]],
  ['Desk questions', [0, 0, 6, 12, 15, 21, 26, 30]],
  ['Contract summaries (Legal)', [null, null, null, 3, 6, 9, 11, 14]],
];
const COHORTS: [string, (number | null)[]][] = [
  ['First used 3 Nov (6)', [100, 83, 67, 67, 50, 50]],
  ['10 Nov (5)', [100, 80, 80, 60, 60, null]],
  ['17 Nov (7)', [100, 86, 71, 71, null, null]],
  ['24 Nov (9)', [100, 78, 67, null, null, null]],
  ['1 Dec (6)', [100, 67, null, null, null, null]],
  ['8 Dec (5)', [100, null, null, null, null, null]],
];
const LADDER = { stages: ['Aware', 'Tried', 'Repeated', 'Habit', 'Trusted to run'], teams: [
  { name: 'Operations', eligible: 24, counts: [1, 3, 5, 11, 4] },
  { name: 'Compliance', eligible: 21, counts: [3, 3, 4, 9, 2] },
  { name: 'Legal', eligible: 18, counts: [6, 3, 3, 3, 0] },
] };
const TRIGGER_LABEL: Record<string, string> = { missing_input: 'A run got stuck: input missing', stopped_input: 'A run stopped before the match', how_to: 'A how-to question', asked: 'Opened by hand' };


// Sample adoption figures for Operations, Legal and Compliance. All made up. Live figures from this demo are marked "Live".
const FUNNELS: Record<string, { cov: string; rows: [string, number, string][] }> = {
  nda: { cov: '58%', rows: [['Eligible', 18, ''], ['Aware', 16, 'Two never saw it on Home'], ['Tried', 14, 'Unsure it was cleared for prime broker statements'], ['Got a result', 14, ''], ['Accepted', 12, 'Wrong rule on FX timing'], ['Came back within 7 days', 10, ''], ['Habit', 6, 'Few statements for three people']] },
  summarize: { cov: 'No task source yet', rows: [['Eligible', 63, ''], ['Aware', 52, 'Not featured outside Operations'], ['Tried', 41, ''], ['Got a result', 40, ''], ['Accepted', 26, 'Used for statements: wrong skill'], ['Came back within 7 days', 18, ''], ['Habit', 8, '']] },
  cashbreak: { cov: '71%', rows: [['Eligible', 24, ''], ['Aware', 23, ''], ['Tried', 22, ''], ['Got a result', 21, 'Missing custodian statement'], ['Accepted', 17, 'Wrong owner on two breaks, fixed in v1.5'], ['Came back within 7 days', 15, ''], ['Habit', 11, '']] },
};
const BEFORE_AFTER: Record<number, [string, string]> = { 4: ['76%', '81%'], 5: ['81%', '84%'], 6: ['84%', '85%'] };
const TABS: [string, string][] = [['overview', 'Overview'], ['funnel', 'Funnel'], ['quality', 'Quality and learning'], ['lantern', 'Lantern'], ['people', 'People and opportunities'], ['measure', 'How we measure']];
const vs = (n: number) => `v1.${n}`;

export function AdoptionView({ initialTab, log, helped, skills, picks, live, forkedName }: { initialTab?: string; log: LogRow[]; helped: number; skills: { id: string; name: string }[]; picks: Record<string, string>; live: LiveStats; forkedName?: string | null }) {
  const [tab, setTab] = useState(TABS.some(([k]) => k === initialTab) ? initialTab! : 'overview');
  const tabRow = useTabInView(tab);
  const [skill, setSkill] = useState('nda');
  const [feed, setFeed] = useState<Record<string, string>>({ Operations: '', Legal: '', Compliance: '', ...picks });
  const [saving, startSave] = useTransition();
  const [saved, setSaved] = useState('');
  const F = FUNNELS[skill];
  const undone = log.filter((l) => l.undone).length;
  const fb = live.feedback.total;
  const L = live.lantern;
  // Once someone forks the corporate action skill (Sarah on Wednesday in the story), the ask it answers is no longer "no skill".
  // Who forked it is read from the skill (`forkedBy`), not assumed: Mike or Alex can fork it from New skill.
  const forked = skills.find((k) => k.id === 'license');
  const lanOpens = Object.values(L.opens).reduce((a, b) => a + b, 0);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '\u2014');
  // Rates follow the page's own rule: the denominator shows, and a handful reads as counts, not a percentage.
  // Runs still waiting for a review, or stopped before a result, haven't been accepted or turned down: they stay out of the rate.
  const acc = share(live.accepted, live.reviewed);
  const notYet = [live.waitingReview ? `${live.waitingReview} waiting for review` : '', live.stopped ? `${live.stopped} stopped before a result` : ''].filter(Boolean).join(', ');
  const yes = share(live.feedback.yes, fb);
  // A single skill's answers (On its own's matches, position files, drafts) aren't runs: Accept and Not right count here.
  const A = live.answers;
  const ans = share(A.accepted, A.decided);
  const ansNotYet = [A.notRight ? `${A.notRight} marked not right` : '', A.waiting ? `${A.waiting} waiting for an answer` : ''].filter(Boolean).join(', ');
  const answered = L.helpful + L.notHelpful;
  const helpedBy = share(L.helpful, answered);
  const through = share(L.resolved, L.stuck - L.stillOpen);
  return (
    <div className="scrollarea"><div className="wrap wide adopt">
      <div className="pagehead"><h1>Adoption</h1><span className="desc">Operations, Legal and Compliance. Sample data, except figures marked Live, which come from this demo.</span></div>
      <div className="tabs" role="tablist" ref={tabRow} onKeyDown={tabKeys} style={{ marginTop: 0 }}>
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'overview' && (
        <div className="adoptgrid" key="overview">
          <div className="kpis">
            {KPIS.map((k) => (
              <div className="kpi" key={k.label}>
                <span className="kpil">{k.label}</span>
                <b className="num">{k.now}</b>
                <span className="kpid up">{k.delta}</span>
                <Spark values={k.series} label={`${k.label}, last 8 weeks`} />
                <small>{k.note}</small>
              </div>
            ))}
          </div>
          <section className="panel span2" aria-label="The adoption ladder"><h2>The adoption ladder</h2><p className="sub">Each person counted once, at the furthest step they reached. Trusted to run: they let at least one workflow run on its own.</p>
            <Ladder teams={LADDER.teams} stages={LADDER.stages} caption="People by team, this week" />
          </section>
          <section className="panel span2" aria-label="Coverage by workflow"><h2>Coverage by workflow</h2><p className="sub">Share of eligible tasks done with a skill and accepted, week by week. Blank: no task source yet.</p>
            <Heat rows={COVERAGE.map((c) => c[0])} cols={WEEKS} values={COVERAGE.map((c) => c[1])} caption="Coverage, last 8 weeks" empty="No task source" />
          </section>
          <section className="panel" aria-label="Outcomes"><h2>Outcomes</h2><p className="sub">One measure per function, median this month versus the month before Tend</p>
            <Dumbbell caption="Cycle time" rows={[
              { label: 'Statement in to breaks cleared', before: 5.5, now: 2.1, unit: 'h', fmt: (v) => `${v} h` },
              { label: 'Cash break opened to resolved', before: 7.9, now: 5.2, unit: 'h', fmt: (v) => `${v} h` },
              { label: 'Pre-clearance request to answer', before: 126, now: 6, unit: 'min', fmt: (v) => (v >= 60 ? `${(v / 60).toFixed(1)} h` : `${v} min`) },
            ]} />
          </section>
          <section className="panel" aria-label="Live from this demo"><h2>Live from this demo</h2><p className="sub">Counted from Tend&rsquo;s own event log as you use it</p>
            <div className="livegrid">
              <div><span className="livetag">Live</span><b className="num">{live.runs}</b><span>workflow run{live.runs === 1 ? '' : 's'}</span></div>
              <div><span className="livetag">Live</span><b className="num">{acc.big}</b><span>{live.reviewed ? <>reviewed runs accepted{acc.of ? ` (${acc.of})` : ''}</> : <>No runs reviewed yet</>}{notYet ? <><br />{notYet}</> : null}</span></div>
              <div><span className="livetag">Live</span><b className="num">{ans.big}</b><span>{A.decided ? <>answers from a single skill accepted{ans.of ? ` (${ans.of})` : ''}</> : <>No answers from a single skill reviewed yet</>}{ansNotYet ? <><br />{ansNotYet}</> : null}</span></div>
              <div><span className="livetag">Live</span><b className="num">{yes.big}</b><span>{fb ? <>said Yes to &ldquo;{RUN_FEEDBACK_QUESTION}&rdquo;{yes.of ? ` (${yes.of})` : ''}</> : <>No answers to &ldquo;{RUN_FEEDBACK_QUESTION}&rdquo; yet</>}{live.feedback.notYes ? <><br />{live.feedback.notYes}</> : null}</span></div>
              <div><span className="livetag">Live</span><b className="num">{live.replies}</b><span>chat answer{live.replies === 1 ? '' : 's'}{live.inputTokens ? `, ${pct(live.cacheRead, live.inputTokens)} of input read from cache` : ''}</span></div>
            </div>
          </section>
        </div>
      )}

      {tab === 'funnel' && (
        <div className="adoptgrid" key="funnel">
          <section className="panel span2" aria-label="Where people stall"><h2>Where people stall</h2><p className="sub">This week, by skill, with the main reason at each drop</p>
            <div className="skillsel">{([['nda', 'Match and explain cash breaks'], ['summarize', 'Summarize a document'], ['cashbreak', 'Review aged breaks']] as [string, string][]).map(([k, l]) => <button key={k} className={skill === k ? 'on' : ''} aria-pressed={skill === k} onClick={() => setSkill(k)}>{l}</button>)}</div>
            <Funnel key={skill} caption={`Coverage: ${F.cov}`} stages={F.rows.map(([name, n, why]) => ({ name, n, why: why || undefined }))} />
          </section>
          <section className="panel span2" aria-label="Return rate by first-use week"><h2>Who keeps using it</h2><p className="sub">Share of each starting group still running a skill in each week after their first. Match and explain cash breaks.</p>
            <Heat rows={COHORTS.map((c) => c[0])} cols={['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Week 6']} values={COHORTS.map((c) => c[1])} caption="Return rate by first-use week" empty="Too early" />
          </section>
        </div>
      )}

      {tab === 'quality' && (
        <div className="adoptgrid" key="quality">
          <div className="kpis three">
            <div className="kpi"><span className="kpil">Flag to fix</span><b className="num">14 h</b><small>Median from a person&rsquo;s flag to an applied fix</small></div>
            <div className="kpi"><span className="kpil">Gaps fixed in 7 days</span><b className="num">64%</b><small>Of skill-gap signals</small></div>
            <div className="kpi"><span className="kpil">Judge agreement</span><b className="num">88%</b><small>Verdicts matching the expert-checked set</small></div>
          </div>
          <section className="panel" aria-label="Why answers were not right"><h2>Why answers were not right</h2><p className="sub">All skills, this week, by cause</p>
            <Bars caption="Answers marked Partly or No" rows={[{ label: 'Missing context', v: 14, note: 'Fixed by input rules and tips' }, { label: 'Skill gap', v: 9, note: 'Fixed overnight' }, { label: 'Wrong skill', v: 7, note: 'Sharpen descriptions' }, { label: 'Preference', v: 6, note: 'Saved to memory' }, { label: 'Quality', v: 2, note: 'Caught by quote checks' }]} />
          </section>
          <section className="panel" aria-label="The fix loop"><h2>The fix loop</h2><p className="sub">From what people flag to what reaches everyone</p>
            <Funnel caption="This week" stages={[{ name: 'Signals from runs', n: 46 }, { name: 'Sorted as skill gaps', n: 18, why: 'The rest were context, preference or one-offs' }, { name: 'Fixes proposed', n: 12, why: 'Several signals, one fix' }, { name: 'Passed replay', n: 9, why: 'Broke a saved answer' }, { name: 'Applied', n: 8, why: 'Waiting for approval' }]} />
          </section>
          <section className="panel span2" aria-label="What the skills learned"><h2>What the skills learned</h2><p className="sub">Every change, its source, and the accept rate in the week before and after. {undone ? `${undone} undone.` : ''}</p>
            <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Skill</th><th>Version</th><th>Change</th><th>Source</th><th>Before / after</th><th><span className="sronly">Status</span></th></tr></thead><tbody>
              {log.map((l) => (
                <tr key={l.sid + l.v} style={l.undone ? { opacity: 0.5 } : undefined}>
                  <td>{l.skill}</td><td>{vs(l.v)}</td><td>{l.change}</td><td>{l.source}</td>
                  <td>{l.note && !l.undone ? 'Not live yet' : l.sid === 'nda' && BEFORE_AFTER[l.v] ? <>{BEFORE_AFTER[l.v][0]} / <span className="up">{BEFORE_AFTER[l.v][1]}</span></> : l.sid === 'cashbreak' ? <>77% / <span className="up">80%</span></> : 'Too early'}</td>
                  <td>{l.note ?? ''}</td>
                </tr>
              ))}
            </tbody></table></div>
            {log.length <= 1 && <p className="note" style={{ marginTop: 8 }}>Run the story as Sarah (Monday and Tuesday, then Next day) to see changes appear here.</p>}
          </section>
        </div>
      )}

      {tab === 'lantern' && (
        <div className="adoptgrid" key="lantern">
          <div className="kpis">
            <div className="kpi"><span className="kpil">Opened <span className="livetag">Live</span></span><b className="num">{lanOpens}</b><small>{lanternOpensLine(L.opens)}</small></div>
            <div className="kpi"><span className="kpil">Helped <span className="livetag">Live</span></span><b className="num">{helpedBy.big}</b><small>{!answered ? <>No answers to &ldquo;Did this help?&rdquo; yet</> : helpedBy.of ? <>{helpedBy.of} who answered &ldquo;Did this help?&rdquo;</> : <>Said Yes to &ldquo;Did this help?&rdquo;</>}</small></div>
            <div className="kpi"><span className="kpil">Got the run through <span className="livetag">Live</span></span><b className="num">{through.big}</b><small>Stuck runs accepted after Lantern opened{through.of ? ` (${through.of})` : ''}{L.stillOpen ? `. ${plural(L.stillOpen, 'run')} not finished yet` : ''}</small></div>
            <div className="kpi"><span className="kpil">Acted on <span className="livetag">Live</span></span><b className="num">{Object.values(L.actions).reduce((a, b) => a + b, 0)}</b><small>{lanternActionsLine(L.actions)}</small></div>
          </div>
          <section className="panel" aria-label="Why Lantern opened"><h2>Why Lantern opened</h2><p className="sub">This demo, by trigger</p>
            {lanOpens ? <Bars caption="Opens" rows={Object.entries(L.opens).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: TRIGGER_LABEL[k] ?? k, v, note: k === 'asked' ? lanternByHandNote(L.byHand) || undefined : undefined }))} /> : <p className="desc">Nothing yet. Run the Halden statement as Sarah, or ask &ldquo;how do I&hellip;&rdquo; in a chat.</p>}
          </section>
          <section className="panel" aria-label="How-to topics"><h2>How-to topics</h2><p className="sub">What people asked Lantern about, and how often its answer helped</p>
            {Object.keys(L.topics).length ? <Bars caption="Questions" rows={howToTopicRows(L.topics, L.topicHelp)} /> : <p className="desc">No how-to questions yet.</p>}
          </section>
          <section className="panel span2" aria-label="Reading these numbers"><h2>Reading these numbers</h2>
            <p className="desc">Few people answer &ldquo;Did this help?&rdquo;, so <b>got the run through</b> is the main measure: it&rsquo;s what people did, not what they said. A topic that helps under half the time gets rewritten. How-to questions Lantern can&rsquo;t answer go to the chat and are reviewed weekly; recurring ones become topics.</p>
          </section>
        </div>
      )}

      {tab === 'measure' && (
        <div className="adoptgrid" key="measure">
          <section className="panel span2" aria-label="How each number is captured"><h2>How each number is captured, and where it goes wrong</h2><p className="sub">What we count, where it comes from in practice, the traps, and what we do about each.</p>
            <div className="measures">{MEASURES.map((m) => (
              <details key={m.name} className="measure">
                <summary><b>{m.name}</b><span>{m.definition}</span></summary>
                <dl>
                  <dt>Captured from</dt><dd>{m.source}</dd>
                  <dt>Where it goes wrong</dt><dd><ul>{m.pitfalls.map((x) => <li key={x}>{x}</li>)}</ul></dd>
                  <dt>How we handle it</dt><dd><ul>{m.handling.map((x) => <li key={x}>{x}</li>)}</ul></dd>
                </dl>
              </details>
            ))}</div>
          </section>
          <section className="panel span2" aria-label="Rules for every number"><h2>Rules for every number</h2>
            <ul className="rules">
              <li><b>Count what people did, not what they opened.</b> Active means a skill ran to a result; covered means the result was accepted and the item closed.</li>
              <li><b>Show the denominator.</b> &ldquo;58% (14 of 24)&rdquo;, and no percentage for fewer than 5 people.</li>
              <li><b>Team totals for leads.</b> No one&rsquo;s individual numbers go to their manager; groups under 5 are merged.</li>
              <li><b>Definitions are versioned.</b> A change to a definition starts a new line on the chart, never a silent jump.</li>
              <li><b>Outcomes need a comparison.</b> Before and after per person, or a team that starts later, never a raw trend alone.</li>
            </ul>
          </section>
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
          <section className="panel" aria-label="Tried once, didn’t return"><h2>Tried once, didn&rsquo;t return</h2><p className="sub">Names shown because everyone here is made up</p>
            <table><tbody>
              <tr><td>Jordan Lee</td><td>Summarize a document. Last reason: wrong skill</td></tr>
              <tr><td>Ana Ruiz</td><td>Match and explain cash breaks. Didn&rsquo;t know which ledger account to pick</td></tr>
              <tr><td>Ben Okafor</td><td>Explain a cash break. Left after 40 seconds</td></tr>
            </tbody></table>
          </section>
          <section className="panel" aria-label="Where the pull is"><h2>Where the pull is</h2><p className="sub">{forked ? 'Repeated asks, new skills and tasks with low coverage' : 'Repeated asks with no skill, and tasks with low coverage'}</p>
            <table><tbody>
              <tr><td>&ldquo;Match this corporate action&rdquo;</td><td>{forked ? (
                <>6 asks by 4 people. {forkedName ?? 'Someone'} forked <Link className="linkbtn" href={skillPath('license')}>{forked.name}</Link>. {feed.Operations === 'license'
                  ? <span className="pill" id="pull-featured" tabIndex={-1}>Featured for Operations</span>
                  : <button type="button" className="btn" onClick={() => { if (saving) return; setFeed({ ...feed, Operations: 'license' }); setSaved(''); requestAnimationFrame(() => document.getElementById('pull-featured')?.focus()); startSave(async () => { await setTeamPick('Operations', 'license'); setSaved('Operations'); }); }}>Feature it for Operations</button>}</>
              ) : <>6 asks by 4 people. <Link className="btn" href="/skills/new?fork=nda">Fork a skill</Link></>}</td></tr>
              <tr><td>&ldquo;Explain this failed trade&rdquo;</td><td>4 asks by 2 people</td></tr>
              <tr><td>Position breaks (Operations)</td><td>22% coverage; skill exists but few know it</td></tr>
            </tbody></table>
          </section>
          <section className="panel" aria-label="Core AI picks"><h2>Core AI picks</h2><p className="sub">Featured on Home for each team. Sarah is in Operations.</p>
            <div style={{ display: 'grid', gap: 10 }}>{Object.keys(feed).map((team) => (
              <label style={{ display: 'grid', gap: 4 }} key={team}><span className="desc">{team}{saved === team && !saving && <span className="pill" style={{ marginLeft: 8 }}>Saved</span>}</span>
                <select id={'feed-' + team} className="search" value={feed[team]} aria-busy={saving || undefined} onChange={(e) => { const v = e.target.value; setFeed({ ...feed, [team]: v }); setSaved(''); startSave(async () => { await setTeamPick(team, v); setSaved(team); }); }}><option value="">Nothing featured</option>{skills.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
              </label>
            ))}</div>
          </section>
        </div>
      )}
    </div></div>
  );
}
