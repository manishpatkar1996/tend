'use client';
import { Fragment, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { dismissSuggestedWorkflow } from '@/app/actions';
import type { Health } from '@/lib/stats';
import { Icon } from './icon';
import { Ring } from './ring';

export type WfStepData = { name: string; kind: string; skillId: string | null; cls: string; note: string };
export type WfCardData = { id: string; name: string; isNew: boolean; sub: string; health: Health; coverage: string; done: number; total: number; steps: WfStepData[] };
export type SkillRowData = { id: string; name: string; description: string; team: string; clearedFor: string; isNew: boolean; approval: boolean; uses: number; accept: number; trend: string; learned: number; myRuns: number };
export type SuggestedWfData = { id: string; name: string; ev: string; steps: string[] };

const WHO: Record<string, [string, string]> = { tend: ['Tend', 'tend'], skill: ['Skill', 'skill'], you: ['You', 'you'], gap: ['No skill yet', 'gap'] };

export function WfCard({ w }: { w: WfCardData }) {
  return (
    <section className="wf" data-workflow={w.id}>
      <div className="wfh">
        <span className="wfic"><Icon name="flow" /></span>
        <div className="wft">
          <h3 className="wflink"><Link href={`/workflows/${w.id}`}>{w.name}</Link>{w.isNew && <> <span className="pill">New this month</span></>}</h3>
          <span className="desc">{w.sub}</span>
        </div>
        <div className="wfmeta">
          <span className={'health ' + w.health.cls}>{w.health.label}</span>
          <span className="desc" style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Ring done={w.done} total={w.total} size={18} />{w.coverage}</span>
        </div>
        <Link className="btn" href={`/workflows/${w.id}`} aria-label={`Open ${w.name}`}>Open</Link>
        <Link className="btn ghost" href={`/chat?workflow=${w.id}`} aria-label={`Run ${w.name}`}>Run</Link>
      </div>
      <div className="wfchain">
        {w.steps.map((st, i) => {
          const who = WHO[st.kind] ?? WHO.gap;
          return (
            <Fragment key={i}>
              {i > 0 && <span className="wfarr"><Icon name="arrow" /></span>}
              <Link className={'stc ' + who[1] + (st.cls ? ' ' + st.cls : '')} href={st.skillId ? `/skills/${st.skillId}` : `/workflows/${w.id}`}>
                <span className={'who ' + who[1]}>{who[0]}</span><b>{st.name}</b><small>{st.note}</small>
              </Link>
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}

function Legend() {
  return (
    <div className="legend">
      <span><span className="wfic sm"><Icon name="flow" /></span><span><b>Workflow</b><small>Work you do again and again</small></span></span>
      <span><span className="skt"><Icon name="leaf" /> Skill</span><span><b>Skill</b><small>Does one step of it for you, and improves every night</small></span></span>
      <span><span className="wfic sm add"><Icon name="plus" /></span><span><b>Add or create</b><small>More skills for a step, or new ones for anything not covered</small></span></span>
    </div>
  );
}

function SuggestedWf({ list }: { list: SuggestedWfData[] }) {
  const [pending, start] = useTransition();
  if (!list.length) return null;
  return (
    <section className="suggested" style={pending ? { opacity: 0.7 } : undefined}>
      <div className="sughead"><span className="sugbadge"><Icon name="spark" /> Suggested</span><h2>Work Tend spotted that isn’t set up yet</h2></div>
      <p className="desc" style={{ margin: '2px 0 4px' }}>Found by the overnight run in your email and chats. Set one up and new work like it shows up on Home with the right steps.</p>
      {list.map((x) => (
        <div className="sugcard" key={x.id}>
          <div style={{ flex: 1, minWidth: 0 }}><b>{x.name}</b><span className="desc">{x.ev}</span><span className="sugsteps">{x.steps.join(' → ')}</span></div>
          <Link className="btn sugbtn" href={`/workflows/new?from=${x.id.replace(/^sw-/, '')}`}>Set it up</Link>
          <button className="btn ghost" disabled={pending} onClick={() => start(() => dismissSuggestedWorkflow(x.id))}>Not mine</button>
        </div>
      ))}
    </section>
  );
}

function SkillRow({ s, mine }: { s: SkillRowData; mine: boolean }) {
  const trendCls = /up/.test(s.trend) ? 'up' : /down/.test(s.trend) ? 'down' : 'desc';
  return (
    <div className="srow" role="row" data-skill={s.id}>
      <Link className="sname" href={`/skills/${s.id}`}>
        <b>{s.name}</b>{s.isNew && <span className="pill" style={{ marginLeft: 6 }}>New</span>}
        {s.approval && <span title="Changes need approval" style={{ color: 'var(--muted)', marginLeft: 6, display: 'inline-flex', width: 13, verticalAlign: -1 }}><Icon name="lock" /></span>}
        <span className="desc">{s.description}</span>
      </Link>
      <span className="cell"><span className="lbl">Team</span>{s.team}</span>
      <span className="cell"><span className="lbl">Cleared for</span><span className="desc">{s.clearedFor}</span></span>
      <span className="cell"><span className="lbl">{mine ? 'Your runs' : 'Uses'}</span>{mine ? s.myRuns : s.uses} this week</span>
      <span className="cell"><span className="lbl">Accepted</span>{s.accept ? <>{s.accept}% <small className={trendCls}>{s.trend}</small></> : <span className="desc">Not used yet</span>}{s.learned > 0 && <small className="learned" style={{ display: 'block' }}>Learned {s.learned} this week</small>}</span>
      <span className="cell act"><Link className="btn" href={`/chat?skill=${s.id}`} aria-label={`Try ${s.name}`}>Try</Link></span>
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
      <div className="stable" role="table">
        <div className="srow shead" role="row"><span>Skill</span><span>Team</span><span>Cleared for</span><span>{mine ? 'Your runs' : 'Uses'}</span><span>Accepted</span><span></span></div>
        {list.length ? list.map((s) => <SkillRow key={s.id} s={s} mine={mine} />) : <p className="desc" style={{ padding: 16 }}>No skills match.</p>}
      </div>
    </>
  );
}

export function WorkflowsView({ initialTab, persona, cards, skills, mine, recs, hasCreditSkill, suggested }: { initialTab?: string; persona: string; cards: WfCardData[]; skills: SkillRowData[]; mine: string[]; recs: { id: string; name: string; note: string }[]; hasCreditSkill: boolean; suggested: SuggestedWfData[] }) {
  const isS = persona === 'sarah';
  const [tab, setTab] = useState(initialTab && ['wf', 'mine', 'all', 'sugg'].includes(initialTab) && (initialTab !== 'wf' || isS) && (initialTab !== 'mine' || !isS) ? initialTab : isS ? 'wf' : 'mine');
  const [newWf, setNewWf] = useState('');
  const router = useRouter();
  const addWf = () => { if (newWf.trim()) router.push('/workflows/new?name=' + encodeURIComponent(newWf.trim())); };
  const first: [string, string] = isS ? ['wf', `My workflows (${cards.length})`] : ['mine', `My skills (${mine.length})`];
  const tabs: [string, string][] = [first, ['all', `Skills library (${skills.length})`], ['sugg', 'Suggested skills']];
  return (
    <div className="scrollarea"><div className="wrap wide">
      <div className="pagehead"><h1>Workflows</h1><Link className="btn pri" href="/workflows/new"><Icon name="plus" /> Create a workflow</Link></div>
      <p className="sub" style={{ margin: '-6px 0 14px', maxWidth: '72ch' }}>{isS ? 'The work you do again and again. Each workflow has steps, the skills that do them, and your preferences for how it’s done. Open one to see its inputs and rules, or run it.' : 'The skills you use. Tonight’s overnight run improves every skill here.'}</p>
      <div className="tabs" role="tablist" style={{ marginTop: 0 }}>
        {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'wf' && (
        <div>
          <SuggestedWf list={suggested} />
          <Legend />
          <div className="wflist">{cards.map((w) => <WfCard key={w.id} w={w} />)}</div>
          <section className="wf addwf">
            <div className="wfh"><span className="wfic add"><Icon name="plus" /></span><div className="wft"><h3>Add a workflow</h3><span className="desc">Work Tend hasn’t spotted yet. It will suggest skills for each step, or you can create one.</span></div></div>
            <div className="agentedit" style={{ marginTop: 10 }}>
              <input id="new-wf" placeholder="e.g. Vendor setup and bank detail changes" value={newWf} onChange={(e) => setNewWf(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addWf(); }} aria-label="New workflow" />
              <button className="btn" disabled={!newWf.trim()} onClick={addWf}>Add workflow</button>
            </div>
          </section>
        </div>
      )}

      {tab === 'mine' && <SkillTable skills={skills.filter((s) => mine.includes(s.id))} mine />}
      {tab === 'all' && <SkillTable skills={skills} mine={false} />}

      {tab === 'sugg' && (
        <div className="homegrid" style={{ marginTop: 0 }}>
          <section className="sec"><h2>Recommended for you</h2><div className="list">
            {recs.map((s) => <div className="lrow" key={s.id}><span className="t"><b>{s.name}</b><br /><small>{s.note}</small></span><Link className="btn" href={`/skills/${s.id}`} aria-label={`Open ${s.name}`}>Open</Link></div>)}
          </div></section>
          <section className="sec"><h2>Asked for, with no skill yet</h2><div className="list">
            {!hasCreditSkill && <div className="lrow"><span className="t"><b>Check a credit note</b><br /><small>6 asks from 4 people in Operations this week. Forking Check a vendor invoice covers most of it</small></span><Link className="btn pri" href="/skills/new?fork=nda">Fork a skill</Link></div>}
            <div className="lrow"><span className="t"><b>Explain a vendor contract renewal</b><br /><small>4 asks from 2 people</small></span><Link className="btn" href="/skills/new">Describe it</Link></div>
          </div></section>
        </div>
      )}
    </div></div>
  );
}
