import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import Link from 'next/link';
import { DotField } from '@/components/dot-field';
import { getSession, DAYS } from '@/lib/session';
import { tasksFor, workflowNames, skillNames, openProposals, weekFor, workflowsWithSteps, helpedBy, composerData } from '@/lib/queries';
import { impact } from '@/lib/stats';
import { Icon } from '@/components/icon';
import { SrcTag } from '@/components/src-tag';
import { AutoRunAsk } from '@/components/home-client';
import { StartComposer, TaskButton } from '@/components/chat-client';
import { SuggestionItem } from '@/components/improve-client';
import { chats as chatsTable, skills as skillsTable } from '@/db/schema';
import { and as andOp, eq as eqOp } from 'drizzle-orm';
import { Impact } from '@/components/impact';

const TYPE_ICON: Record<string, string> = { nda: 'file', markup: 'file', license: 'file', followup: 'send', message: 'chat', compliance: 'shield', insight: 'chart', ready: 'check' };
// Made-up team figures for Alex: [skill, people who let it run on its own, people who use it].
const AUTO_RUN_TEAM: [string, number, number][] = [['Match and explain cash breaks', 9, 14], ['Draft a custodian query', 3, 11], ['Match position breaks', 1, 6]];
// Alex's insight tasks open a page; everything else opens a chat with the task.
const GO: Record<string, string> = { 'summarize-edit': '/skills/summarize', newskill: '/skills/new?fork=nda', picks: '/adoption?tab=people', people: '/adoption?tab=people' };
const GROUPS: [string, string][] = [['needs', 'Needs you'], ['ready', 'Ready for you'], ['waiting', 'Waiting on others']];

async function HomeView() {
  const s = await getSession();
  const [tasks, wf, sk, props, week, wfs, helped, composer] = await Promise.all([tasksFor(s.db, s.personaId, s.day, s.autoRun), workflowNames(s.db), skillNames(s.db), openProposals(s.db, s.personaId, s.day), weekFor(s.db, s.personaId), workflowsWithSteps(s.db, 'sarah'), helpedBy(s.db, s.personaId), composerData(s.db, s.personaId, s.toolkit)]);
  const sarah = s.personaId === 'sarah';
  const alex = s.personaId === 'alex';
  // Asked once Sarah has reviewed a few checks (from Wednesday), until she answers.
  const askAuto = sarah && s.day >= 2 && !s.autoRun && !s.autoRunAsked;
  const imp = alex ? null : impact({ persona: s.personaId, day: s.day, toolkit: s.toolkit, autoRun: s.autoRun, week, helped, workflows: wfs });
  const nextTask = imp?.nextSkill ? tasks.find((x) => x.skillId === imp.nextSkill) ?? null : null;
  const needs = tasks.filter((x) => x.grp === 'needs').length;
  const ready = tasks.filter((x) => x.grp === 'ready').length;
  const first = tasks.find((x) => x.grp === 'needs');
  const improve = props.filter((p) => !['new_workflow', 'add_step', 'input_change', 'workflow_change'].includes(p.kind));
  const openCount = improve.filter((p) => p.status === 'open' || (p.kind === 'ask' && p.status === 'open')).length;
  const [halyard] = await s.db.select({ id: chatsTable.id }).from(chatsTable).where(andOp(eqOp(chatsTable.personaId, s.personaId), eqOp(chatsTable.documentId, 'corvane')));
  const halyardChat = halyard?.id ?? null;
  // Core AI's pick for this person's team (set on Adoption by Alex).
  const pickId = alex ? '' : s.picks[s.persona.team] ?? '';
  const [pick] = pickId ? await s.db.select({ id: skillsTable.id, name: skillsTable.name, description: skillsTable.description }).from(skillsTable).where(eqOp(skillsTable.id, pickId)) : [];
  const pickTask = pick ? tasks.find((x) => x.skillId === pick.id && x.grp === 'needs') ?? null : null;
  return (
    <div className="scrollarea"><div className="wrap wide">
      <header className="dothero"><DotField />
      <p className="kicker">{DAYS[s.day]} · {s.persona.role}</p>
      <h1 className="hello">{s.day === 0 ? 'Good morning' : 'Morning'}, {s.persona.first}</h1>
      <p className="sub">{DAYS[s.day]}. {needs ? `${needs} thing${needs > 1 ? 's' : ''} need${needs > 1 ? '' : 's'} you today` : 'Nothing needs you right now'}{ready ? `, ${ready} ready for review` : ''}.</p></header>
      {!s.onboarded && <section className="panel trustask" style={{ marginTop: 14 }}><h2>Set up Tend for your work</h2><p className="desc" style={{ margin: '6px 0 10px' }}>Four short steps: connect, check the work Tend found, the skills for each step, and how it works. About two minutes.</p><Link className="btn pri" href="/onboarding">Set up my workflows</Link></section>}
      <div className="homelay">
        <div className="homemain">
          <StartComposer data={composer} placeholder="Ask anything, or type @ to run a workflow" down />
          {tasks.length === 0 && (
            <section className="panel" style={{ marginTop: 18 }} aria-label="Nothing to do">
              <h2>You’re all caught up</h2>
              <p className="desc" style={{ marginTop: 4 }}>New statements, breaks and questions show up here as they arrive, with the right workflow picked.</p>
            </section>
          )}
          {GROUPS.map(([g, label]) => {
            const items = tasks.filter((x) => x.grp === g);
            if (!items.length) return null;
            return (
              <section className="qsec" key={g}>
                <div className="qh"><h2>{label}</h2><span className="desc">{items.length}</span></div>
                <div className="list">
                  {items.map((it) => (
                    <div key={it.id} className={'qrow' + (g === 'waiting' ? ' muted' : '')} data-task={it.id}>
                      <span className="qi"><Icon name={TYPE_ICON[it.type] || 'file'} /></span>
                      <div className="qbody">
                        <div className="qsrc"><SrcTag app={it.sourceApp} where={it.sourceWhere} /><span className="desc">{it.meta}</span></div>
                        <div className="qt">{it.title}{it.result && <span className="pill" style={{ marginLeft: 4 }}>{it.result}</span>}</div>
                        {(it.workflowId || it.skillId) && (
                          <div className="qx">
                            {it.workflowId && <span className="wfmini"><Icon name="flow" /> {wf[it.workflowId]}</span>}
                            {it.skillId && <span className="mini"><Icon name="leaf" /> {sk[it.skillId]}{it.skillId === 'nda' && s.autoRun && sarah ? ', on its own' : ''}</span>}
                            {!it.skillId && it.workflowId === 'lic' && <span className="mini gapmini">No skill yet</span>}
                          </div>
                        )}
                        {it.coach && <div className="coach">{it.coach}</div>}
                      </div>
                      {it.action && (it.go && GO[it.go] ? <Link className={'btn' + (it === first ? ' pri' : '')} href={GO[it.go]}>{it.action}</Link> : <TaskButton taskId={it.id} label={it.action} primary={it === first} />)}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        <aside className="homerail">
          {sarah && <AutoRunAsk ask={askAuto} />}
          {!alex && (improve.length ? (
            <section className="panel">
              <div className="qh" style={{ margin: '0 0 4px' }}><h2>Things to improve</h2><span className="desc">{openCount ? `${openCount} to review` : 'All reviewed'}</span></div>
              <p className="desc" style={{ fontSize: 13, marginBottom: 4 }}>{s.day === 0 ? 'From setting up your workflows.' : 'From last night\u2019s run.'} Nothing changes until you accept.</p>
              {improve.map((x) => <SuggestionItem key={x.id} x={{ id: x.id, kind: x.kind, title: x.title, detail: x.detail, tag: x.tag, status: x.status, result: x.result, apply: x.apply }} chatId={x.apply === 'skill' ? halyardChat : null} />)}
            </section>
          ) : (
            <section className="panel">
              <div className="qh" style={{ margin: '0 0 4px' }}><h2>Things to improve</h2></div>
              <p className="desc" style={{ fontSize: 13.5 }}>Tonight’s run looks at the day’s work across your workflows and suggests improvements here: a skill fix, a preference, an input to add. Nothing changes until you accept.</p>
            </section>
          ))}
          {pick && (
            <section className="panel featured" aria-label={`Featured for ${s.persona.team}`}>
              <div className="qh" style={{ margin: '0 0 4px' }}><h2>Featured for {s.persona.team}</h2><span className="desc">Picked by Core AI</span></div>
              <div className="featrow">
                <span className="ic av" style={{ borderRadius: 8 }}><Icon name="leaf" /></span>
                <div><b>{pick.name}</b><span className="desc">{pick.description}</span></div>
              </div>
              <div style={{ marginTop: 10 }}>{pickTask ? <TaskButton taskId={pickTask.id} label="Try it now" /> : <Link className="btn" href={`/skills/${pick.id}`}>See the skill</Link>}</div>
            </section>
          )}
          {alex && (
            <section className="panel">
              <h2>Running on its own across Operations</h2>
              <p className="desc" style={{ margin: '2px 0 10px', fontSize: 13 }}>People who use a skill and let it run on its own</p>
              {AUTO_RUN_TEAM.map(([n, a, b]) => (
                <div className="frow" key={n} style={{ gridTemplateColumns: 'minmax(0,1fr) 80px 56px', marginBottom: 8 }}><span>{n}</span><span className="track"><i style={{ width: (a / b) * 100 + '%' }} /></span><span className="n">{a} of {b}</span></div>
              ))}
            </section>
          )}
        </aside>
      </div>
      {imp && <Impact imp={imp} day={s.day} nextSkill={imp.nextSkill ? { id: imp.nextSkill, name: sk[imp.nextSkill] } : null} nextTask={nextTask ? { id: nextTask.id, title: nextTask.title } : null} />}
      {!alex && <p className="demo" style={{ marginTop: 14 }}>Sources are Outlook, Teams, the fund ledger and ServiceNow. Sample data: the Northbridge statement (Monday), Halden statement (Tuesday) and Larch Mining corporate action (Wednesday) run end to end.</p>}
    </div></div>
  );
}

export default function Home() {
  return <Suspense fallback={<PageLoading />}><HomeView /></Suspense>;
}
