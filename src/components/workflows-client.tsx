'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { dismissSuggestedWorkflow } from '@/app/actions';
import type { Health } from '@/lib/stats';
import { Icon } from './icon';
import { Ring } from './ring';
import { wfPath, skillPath } from '@/lib/slugs';
import { tabKeys, useTabInView } from './tab-keys';
import { useKeepFocus } from './keep-focus';

export type WfStepData = { name: string; kind: string; skillId: string | null; cls: string; note: string };
export type WfCardData = { id: string; name: string; isNew: boolean; sub: string; health: Health; coverage: string; done: number; total: number; steps: WfStepData[] };
export type SkillRowData = { id: string; name: string; description: string; team: string; clearedFor: string; isNew: boolean; approval: boolean; uses: number; accept: number; trend: string; learned: number; myRuns: number };
export type SuggestedWfData = { id: string; name: string; ev: string; steps: string[] };


/** One workflow as a single row: what it is, the skill that does it, how much Tend did, and how it's going. The steps are on its page. */
export function WfRow({ w }: { w: WfCardData }) {
  const skills = w.steps.filter((st) => st.skillId).map((st) => st.note.split('. ')[0]).filter((v, i, arr) => arr.indexOf(v) === i);
  const gaps = w.steps.filter((st) => st.kind === 'gap' || (!st.skillId && st.kind !== 'you' && st.kind !== 'tend')).length;
  return (
    <div className="wfrow" role="listitem" data-workflow={w.id}>
      <span className="wfic"><Icon name="flow" /></span>
      <div className="wfr-main">
        <span className="wfr-title"><Link className="wfr-name" href={wfPath(w.id)}>{w.name}</Link>{w.isNew && <span className="pill">New</span>}</span>
        <span className="desc">{w.sub}</span>
      </div>
      <div className="wfr-skill">
        {skills.length ? skills.map((k) => <span className="mini" key={k}><Icon name="leaf" /> {k}</span>) : null}
        {gaps > 0 && <span className="mini gapmini">{gaps === 1 ? '1 step has no skill' : `${gaps} steps have no skill`}</span>}
        <span className="desc wfr-steps">{w.steps.length === 1 ? '1 step' : `${w.steps.length} steps`}</span>
      </div>
      <div className="wfr-cov" title="Done with Tend"><Ring done={w.done} total={w.total} size={18} /><span>{w.coverage}</span></div>
      <span className={'health ' + w.health.cls}>{w.health.label}</span>
      <Link className="btn sm wfr-run" href={`/chat?workflow=${w.id}`} aria-label={`Run ${w.name}`}>Run</Link>
    </div>
  );
}

function SuggestedWf({ list }: { list: SuggestedWfData[] }) {
  const [pending, start] = useTransition();
  if (!list.length) return null;
  return (
    <section className="sugcards" style={pending ? { opacity: 0.7 } : undefined} aria-label="Work Tend spotted that isn’t set up yet">
      {list.map((x) => (
        <div className="sugrow" key={x.id}>
          <span className="sugic" aria-hidden="true"><Icon name="spark" /></span>
          <div className="sugmain">
            <span className="kicker">Spotted in your email and chats</span>
            <b>{x.name}</b>
            <span className="desc">{x.ev}{x.ev && !/[.!?]$/.test(x.ev.trim()) ? '.' : ''}{x.steps.length ? ` Tend would do it in ${x.steps.length} steps.` : ''}</span>
          </div>
          <div className="sugact">
            <Link className="btn pri sm" href={`/workflows/new?from=${x.id.replace(/^sw-/, '')}`}>Set it up</Link>
            <button className="btn ghost sm" disabled={pending} onClick={() => start(() => dismissSuggestedWorkflow(x.id))}>Not mine</button>
          </div>
        </div>
      ))}
    </section>
  );
}

function SkillRow({ s, mine }: { s: SkillRowData; mine: boolean }) {
  const trendCls = /up/.test(s.trend) ? 'up' : /down/.test(s.trend) ? 'down' : 'desc';
  return (
    <div className="srow" role="row" data-skill={s.id}>
      <span className="sname" role="cell"><Link href={skillPath(s.id)} style={{ display: 'block' }}>
        <b>{s.name}</b>{s.isNew && <span className="pill" style={{ marginLeft: 6 }}>New</span>}
        {s.approval && <span title="Changes need approval" style={{ color: 'var(--muted)', marginLeft: 6, display: 'inline-flex', width: 13, verticalAlign: -1 }}><Icon name="lock" /></span>}
        <span className="desc">{s.description}</span>
      </Link></span>
      <span className="cell" role="cell"><span className="lbl">Team</span>{s.team}</span>
      <span className="cell" role="cell"><span className="lbl">Cleared for</span><span className="desc">{s.clearedFor}</span></span>
      <span className="cell" role="cell"><span className="lbl">{mine ? 'Your runs' : 'Uses'}</span>{mine ? s.myRuns : s.uses} this week</span>
      <span className="cell" role="cell"><span className="lbl">Accepted</span>{s.accept ? <>{s.accept}% <small className={trendCls}>{s.trend}</small></> : <span className="desc">Not used yet</span>}{s.learned > 0 && <small className="learned" style={{ display: 'block' }}>Learned {s.learned} this week</small>}</span>
      <span className="cell act" role="cell"><Link className="btn" href={`/chat?skill=${s.id}`} aria-label={`Try ${s.name}`}>Try</Link></span>
    </div>
  );
}

function SkillTable({ skills, mine }: { skills: SkillRowData[]; mine: boolean }) {
  const [q, setQ] = useState('');
  const [team, setTeam] = useState('All');
  const [sort, setSort] = useState('used');
  const teams = ['All', ...Array.from(new Set(skills.map((s) => s.team)))];
  const list = skills
    .filter((s) => (s.name + s.description + s.team + s.clearedFor).toLowerCase().includes(q.toLowerCase()) && (team === 'All' || s.team === team))
    .sort((a, b) => (sort === 'used' ? b.uses - a.uses : sort === 'accept' ? b.accept - a.accept : b.learned - a.learned));
  return (
    <>
      <div className="toolbar">
        <input className="search" id="skill-search" placeholder="Search by name, task or team" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search skills" />
        <select className="search" id="skill-team" value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Team" style={{ minWidth: 150 }}>{teams.map((t) => <option key={t} value={t}>{t === 'All' ? 'All teams' : t}</option>)}</select>
        {!mine && <Link className="btn" href="/skills/new"><Icon name="plus" /> Create a skill</Link>}
        <select className="search" id="skill-sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" style={{ minWidth: 170 }}><option value="used">Most used</option><option value="improved">Recently improved</option><option value="accept">Best accepted</option></select>
      </div>
      <div className="stable" role="table" aria-label={mine ? 'My skills' : 'Skills library'}>
        <div className="srow shead" role="row"><span role="columnheader">Skill</span><span role="columnheader">Team</span><span role="columnheader">Cleared for</span><span role="columnheader">{mine ? 'Your runs' : 'Uses'}</span><span role="columnheader">Accepted</span><span role="columnheader"><span className="sronly">Try it</span></span></div>
        {list.length ? list.map((s) => <SkillRow key={s.id} s={s} mine={mine} />) : <div role="row"><p role="cell" className="desc" style={{ padding: 16 }}>No skills match.</p></div>}
      </div>
    </>
  );
}

export function WorkflowsView({ initialTab, persona, cards, skills, mine, recs, hasCreditSkill, suggested }: { initialTab?: string; persona: string; cards: WfCardData[]; skills: SkillRowData[]; mine: string[]; recs: { id: string; name: string; note: string }[]; hasCreditSkill: boolean; suggested: SuggestedWfData[] }) {
  const isS = persona === 'sarah';
  const [tab, setTab] = useState(initialTab && ['wf', 'mine', 'all', 'sugg'].includes(initialTab) && (initialTab !== 'wf' || isS) && (initialTab !== 'mine' || !isS) ? initialTab : isS ? 'wf' : 'mine');
  const tabRow = useTabInView(tab);
  // Not mine takes its row away; a keyboard user goes on to the next one.
  const keep = useKeepFocus<HTMLDivElement>();
  const first: [string, string] = isS ? ['wf', `My workflows (${cards.length})`] : ['mine', `My skills (${mine.length})`];
  const tabs: [string, string][] = [first, ['all', `Skills library (${skills.length})`], ['sugg', 'Suggested skills']];
  return (
    <div className="scrollarea"><div className="wrap wide" ref={keep}>
      <div className="pagehead"><h1>Workflows</h1><Link className="btn pri" href="/workflows/new"><Icon name="plus" /> Create a workflow</Link></div>
      <p className="sub" style={{ margin: '-6px 0 14px', maxWidth: '72ch' }}>{isS ? 'The work you do again and again, and the skills that do it.' : 'The skills you use. Tonight’s overnight run improves every skill here.'}</p>
      <div className="tabs" role="tablist" ref={tabRow} onKeyDown={tabKeys} style={{ marginTop: 0 }}>
        {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'wf' && (
        <div>
          <SuggestedWf list={suggested} />
          <div className="wflist2" role="list" aria-label="My workflows">
            <div className="wfrow wfhead" aria-hidden="true"><span /><span>Workflow</span><span>Skill</span><span>Done with Tend</span><span>Health</span><span /></div>
            {cards.map((w) => <WfRow key={w.id} w={w} />)}
          </div>
          <p className="desc" style={{ marginTop: 10 }}>Open a workflow to see its steps, inputs, rules and runs. <Link className="linkbtn" href="/workflows/new">Add a workflow</Link></p>
        </div>
      )}

      {tab === 'mine' && <SkillTable skills={skills.filter((s) => mine.includes(s.id))} mine />}
      {tab === 'all' && <SkillTable skills={skills} mine={false} />}

      {tab === 'sugg' && (
        <div className="homegrid" style={{ marginTop: 0 }}>
          <section className="sec"><h2>Recommended for you</h2><div className="list">
            {recs.map((s) => <div className="lrow" key={s.id}><span className="t"><b>{s.name}</b><br /><small>{s.note}</small></span><Link className="btn" href={skillPath(s.id)} aria-label={`Open ${s.name}`}>Open</Link></div>)}
          </div></section>
          <section className="sec"><h2>Asked for, with no skill yet</h2><div className="list">
            {!hasCreditSkill && <div className="lrow"><span className="t"><b>Match corporate action breaks</b><br /><small>6 asks from 4 people in Operations this week. Forking Match and explain cash breaks covers most of it</small></span><Link className="btn pri" href="/skills/new?fork=nda">Fork a skill</Link></div>}
            <div className="lrow"><span className="t"><b>Explain a failed trade</b><br /><small>4 asks from 2 people</small></span><Link className="btn" href="/skills/new">Describe it</Link></div>
          </div></section>
        </div>
      )}
    </div></div>
  );
}
