import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import Link from 'next/link';
import { DotField } from '@/components/dot-field';
import { getSession, DAYS } from '@/lib/session';
import { tasksFor, workflowNames, skillNames, openProposals, weekFor, workflowsWithSteps, composerData } from '@/lib/queries';
import { coverage, progress, acceptedFixes, taskHasSkill } from '@/lib/stats';
import { nextLesson, doneLessons, lessonButton, LESSONS, levelFor } from '@/lib/lessons';
import { ranOneHerself } from '@/lib/lesson-signals';
import { LessonList } from '@/components/home-client';
import { TodayList } from '@/components/today-list';
import { WorkCloud, type CloudItem } from '@/components/work-cloud';
import { Icon } from '@/components/icon';
import { AutoRunAsk } from '@/components/home-client';
import { StartComposer, TaskButton } from '@/components/chat-client';
import { SuggestionItem } from '@/components/improve-client';
import { chats as chatsTable, skills as skillsTable, proposals as proposalsTable, skillVersions as skillVersionsTable, events as eventsTable, signals as signalsTable, workflows as workflowsTable } from '@/db/schema';
import { and as andOp, eq as eqOp, desc as descOp, like as likeOp, inArray as inArrayOp } from 'drizzle-orm';
import { wfPath, skillPath } from '@/lib/slugs';
import { Ring } from '@/components/ring';
import { forkedBy, mapForkLine, stuckForkLine } from '@/lib/forked-by';
import { CountUp } from '@/components/motion';
import { onItsOwnOffered } from '@/lib/autonomy';

// Made-up team figures for Alex: [skill, people who let it run on its own, people who use it].
const AUTO_RUN_TEAM: [string, number, number][] = [['Match and explain cash breaks', 9, 14], ['Draft a custodian query', 3, 11], ['Match position breaks', 1, 6]];
// Alex's insight tasks open a page; everything else opens a chat with the task.
const GO: Record<string, string> = { 'summarize-edit': skillPath('summarize'), newskill: '/skills/new?fork=nda', picks: '/adoption?tab=people', people: '/adoption?tab=people' };

// The work cloud: what Tend understands of Sarah's work. Effort and cadence are made up; share comes from this week's runs.
const CLOUD: Record<string, { effort: number; cadence: CloudItem['cadence']; cadenceLabel: string; cluster: string; insight: string }> = {
  nda: { effort: 15, cadence: 'daily', cadenceLabel: 'Every business day', cluster: 'Cash', insight: 'Your biggest piece of work. Fixes here help the whole cash cluster.' },
  stmt: { effort: 13, cadence: 'daily', cadenceLabel: 'Every business day', cluster: 'Positions', insight: 'Priya\u2019s Match position breaks skill fits this. 6 people in Operations use it.' },
  payq: { effort: 6, cadence: 'daily', cadenceLabel: 'About 8 a week', cluster: 'Desk and brokers', insight: 'Most questions are \u201cdid it settle?\u201d: Look up a settlement answers them.' },
  accr: { effort: 3, cadence: 'monthly', cadenceLabel: 'Once a month', cluster: 'Cash', insight: 'Shares statements and the ledger with Daily cash breaks.' },
  lic: { effort: 2, cadence: 'rare', cadenceLabel: 'A few times a month', cluster: 'Positions', insight: 'No skill yet. Forking Match and explain cash breaks covers most of it.' },
  notes: { effort: 3, cadence: 'weekly', cadenceLabel: 'Every Friday', cluster: 'Cash', insight: 'Uses the breaks Daily cash breaks leaves open.' },
  vsetup: { effort: 2, cadence: 'monthly', cadenceLabel: 'Seen 3 times this month', cluster: 'Cash', insight: 'Spotted in your email. Tend can draft this workflow for you.' },
  trueup: { effort: 3, cadence: 'monthly', cadenceLabel: 'Seen twice this week', cluster: 'Desk and brokers', insight: 'Spotted in your email. Check broker commissions could do the checking.' },
};
// Made-up team figures for Alex: why Lantern opened, and lessons finished by step.
// The last line follows the demo: nothing to feature until someone forks the corporate action skill (Sarah, on Wednesday in the
// story; anyone from New skill), then who forked it, then that it's featured once Alex features it (`stuckForkLine`).
const stuckRows = (forkLine: string): [string, number, string][] => [['Late or missing statements', 14, 'A wait-until rule fixed it for 6 people'], ['No access to the fund ledger', 9, 'Ask IT to add the ledger connection for Operations'], ['Wrong skill for the work', 7, 'Summarize a document is being used for statements'], ['Corporate action breaks with no skill', 6, forkLine]];
const TEAM_LESSONS = [38, 31, 35, 17, 12, 6, 9, 5];
// Made-up team totals for Alex's Home.
const TEAM_TILES: [string, string, string][] = [['31 of 41', 'people used Tend this week', 'Up from 24 last week'], ['13', 'workflows running on their own', 'Across 9 people'], ['6', 'fixes taught by the team', 'Re-tested before they went live'], ['2.1 days', 'from a flag to a fix', 'Median, this month']];
const ORDER = ['ready', 'needs', 'waiting'];

async function HomeView() {
  const s = await getSession();
  const [tasks, wf, sk, props, week, wfs, composer] = await Promise.all([tasksFor(s.db, s.personaId, s.day, s.autoRun, { inProgress: true }), workflowNames(s.db), skillNames(s.db), openProposals(s.db, s.personaId, s.day), weekFor(s.db, s.personaId), workflowsWithSteps(s.db, 'sarah'), composerData(s.db, s.personaId, s.toolkit)]);
  const sarah = s.personaId === 'sarah';
  const alex = s.personaId === 'alex';
  // Asked once Sarah has reviewed a few matches (from Wednesday), until she answers.
  const askAuto = sarah && onItsOwnOffered(s.day) && !s.autoRun && !s.autoRunAsked;
  const needs = tasks.filter((x) => x.grp === 'needs').length;
  const ready = tasks.filter((x) => x.grp === 'ready').length;
  const waiting = tasks.filter((x) => x.grp === 'waiting').length;
  const skillIds = new Set((await s.db.select({ id: skillsTable.id }).from(skillsTable)).map((x) => x.id));
  const forker = skillIds.has('license') ? await forkedBy(s.db) : null;
  // Tend is ready for a task only if the skill it needs exists: the Larch split has a workflow but no skill until Sarah forks one.
  const hasSkill = (x: { skillId: string | null; workflowId: string | null }) => taskHasSkill(x, skillIds, (id) => wfs.find((w) => w.id === id)?.firstSkill);
  const picked = tasks.filter((x) => x.grp !== 'waiting' && hasSkill(x)).length;
  const first = tasks.find((x) => x.grp === 'ready' && !x.later) ?? tasks.find((x) => x.grp === 'needs' && !x.later);
  const improve = props.filter((p) => !['new_workflow', 'add_step', 'input_change', 'workflow_change'].includes(p.kind));
  const openCount = improve.filter((p) => p.status === 'open').length;
  const [halden] = await s.db.select({ id: chatsTable.id }).from(chatsTable).where(andOp(eqOp(chatsTable.personaId, s.personaId), eqOp(chatsTable.documentId, 'corvane')));
  // Core AI's pick for this person's team (set on Adoption by Alex).
  const pickId = alex ? '' : s.picks[s.persona.team] ?? '';
  const [pick] = pickId ? await s.db.select({ id: skillsTable.id, name: skillsTable.name, description: skillsTable.description }).from(skillsTable).where(eqOp(skillsTable.id, pickId)) : [];
  const pickTask = pick ? tasks.find((x) => x.skillId === pick.id && x.grp === 'needs' && !x.progress) ?? null : null;

  // Adoption numbers, the next lesson and the work cloud (Sarah and Mike; Alex's team view comes later).
  const allProps = alex ? [] : await s.db.select({ kind: proposalsTable.kind, status: proposalsTable.status, result: proposalsTable.result }).from(proposalsTable).where(eqOp(proposalsTable.personaId, s.personaId));
  const fixes = acceptedFixes(allProps) + (sarah ? (await s.db.select({ id: skillVersionsTable.id }).from(skillVersionsTable).where(andOp(eqOp(skillVersionsTable.skillId, 'nda'), eqOp(skillVersionsTable.status, 'live'), likeOp(skillVersionsTable.source, 'Sarah%')))).length : 0);
  const prog = alex ? null : progress({ persona: s.personaId, day: s.day, week, workflows: wfs, fixes });
  const [lastChat] = await s.db.select({ id: chatsTable.id }).from(chatsTable).where(eqOp(chatsTable.personaId, s.personaId)).orderBy(descOp(chatsTable.createdAt)).limit(1);
  const myChats = alex ? [] : await s.db.select({ id: chatsTable.id, documentId: chatsTable.documentId }).from(chatsTable).where(eqOp(chatsTable.personaId, s.personaId));
  const replies = alex ? [] : await s.db.select({ data: eventsTable.data }).from(eventsTable).where(eqOp(eventsTable.type, 'chat_reply'));
  // Her reviews: an accept, a correction or a flag on a run. Starting a statement isn't a review; the lesson about a line's
  // sources is done once she has reviewed one (until run 84 it counted as done as soon as a run started, even one stopped on its questions).
  const reviews = alex ? [] : await s.db.select({ type: signalsTable.type, runId: signalsTable.runId }).from(signalsTable).where(andOp(eqOp(signalsTable.personaId, s.personaId), inArrayOp(signalsTable.type, ['accept', 'edit', 'flag'])));
  const edits = reviews.filter((r) => r.type === 'edit');
  const [ndaWf] = await s.db.select({ prepareAhead: workflowsTable.prepareAhead }).from(workflowsTable).where(eqOp(workflowsTable.id, 'nda'));
  const signals = { day: s.day, reviewed: reviews.some((r) => r.runId !== null), asked: replies.some((r) => myChats.some((c) => c.id === (r.data as { chatId?: string } | null)?.chatId)), usedAt: alex ? false : await ranOneHerself(s.db, s.personaId), lastChat: lastChat?.id ?? null, corrected: edits.length > 0, improvementOpen: allProps.some((p) => p.kind === 'skill_change' && p.status === 'open'), improvementAccepted: fixes > 0, forked: skillIds.has('license'), prepareAhead: !!ndaWf?.prepareAhead, autoRun: s.autoRun };
  const lesson = alex ? null : nextLesson(signals);
  const lessonsDone = alex ? new Set<number>() : doneLessons(signals);
  const lessonBtn = lesson && lessonButton(lesson.action, (id) => tasks.some((x) => x.id === id && !x.progress), (doc) => myChats.find((c) => c.documentId === doc)?.id ?? null, (id) => tasks.find((x) => x.id === id)?.progress?.chatId ?? null);
  const spotted = props.filter((p) => p.kind === 'new_workflow' && p.status === 'open');
  const cloud: CloudItem[] = alex ? [] : [
    ...wfs.map((w) => {
      const c = coverage(w, week);
      const meta = CLOUD[w.id] ?? { effort: 2, cadence: 'monthly' as const, cadenceLabel: w.perLabel ?? `${w.perWeek} a week`, cluster: 'Cash', insight: '' };
      const skillId = w.firstSkill && skillIds.has(w.firstSkill) ? w.firstSkill : null;
      // A teammate's shared skill she hasn't picked up yet shows a team badge (Priya's Match position breaks).
      const status: CloudItem['skill'] = !skillId ? 'none' : w.id === 'stmt' && !s.toolkit.includes(skillId) ? 'team' : 'mine';
      return { id: w.id, name: w.name, href: wfPath(w.id), effort: meta.effort, steps: w.steps.length, cadence: meta.cadence, cadenceLabel: meta.cadenceLabel, share: c[1] ? c[0] / c[1] : 0, skill: status, skillName: skillId ? sk[skillId] ?? null : null, insight: status === 'none' || w.id !== 'lic' ? meta.insight : mapForkLine(forker, s.personaId), cluster: meta.cluster };
    }),
    ...spotted.map((p) => ({ id: p.apply ?? p.id, name: p.title, href: `/workflows/new?from=${p.apply}`, effort: CLOUD[p.apply ?? '']?.effort ?? 2, steps: ((p.diff as { steps?: unknown[] } | null)?.steps ?? []).length || 4, cadence: CLOUD[p.apply ?? '']?.cadence ?? 'monthly', cadenceLabel: CLOUD[p.apply ?? '']?.cadenceLabel ?? 'Spotted', share: 0, skill: 'spotted' as const, skillName: null, insight: CLOUD[p.apply ?? '']?.insight ?? p.detail ?? '', cluster: CLOUD[p.apply ?? '']?.cluster ?? 'Cash' })),
  ];
  const sentence = alex
    ? `${needs} thing${needs === 1 ? '' : 's'} to act on across Operations.`
    : `${needs + ready ? `${needs + ready} thing${needs + ready === 1 ? '' : 's'} today` : 'Nothing needs you right now'}.${picked ? ` Tend has the right workflow ready for ${picked === needs + ready ? (picked === 1 ? 'it' : 'all of them') : `${picked} of them`}.` : ''}${ready ? ` ${ready} already matched on its own.` : ''}`;

  const today = (
    <section className="today" aria-label="Today">
      <div className="qh"><h2>{alex ? 'Where to act' : 'Today'}</h2><span className="desc">{waiting && tasks.length > waiting ? `${tasks.length - waiting} for you, ${waiting} waiting on others` : `${tasks.length} item${tasks.length === 1 ? '' : 's'}`}</span></div>
      {tasks.length === 0 ? (
        <div className="panel"><h3>You&rsquo;re all caught up</h3><p className="desc" style={{ marginTop: 4 }}>New statements, breaks and questions show up here as they arrive, with the right workflow picked.</p></div>
      ) : (
        <TodayList key={s.day} canSetAside={!alex} rows={tasks.slice().sort((a, b) => ORDER.indexOf(a.grp) - ORDER.indexOf(b.grp)).map((it) => ({
          id: it.id, grp: it.grp, type: it.type, title: it.title, meta: it.meta, sourceApp: it.sourceApp, sourceWhere: it.sourceWhere, result: it.result,
          workflowId: it.workflowId, workflowName: it.workflowId ? wf[it.workflowId] ?? null : null,
          skillName: it.skillId ? `${sk[it.skillId]}${it.skillId === 'nda' && s.autoRun && sarah ? ', on its own' : ''}` : null,
          noSkill: !!it.workflowId && !hasSkill(it), coach: it.progress?.note ?? it.coach, action: it.progress ? 'Continue' : it.action,
          href: it.progress ? `/chat/${it.progress.chatId}` : it.go && GO[it.go] ? GO[it.go] : null, primary: it === first, later: it.later, started: !!it.progress,
          steps: wfs.find((w) => w.id === it.workflowId)?.steps.map((x) => x.name) ?? [],
        }))} />
      )}
    </section>
  );

  const learned = !alex && (
    <section className="panel" id="learned" aria-label="What Tend learned">
      <div className="qh" style={{ margin: '0 0 4px' }}><h2>What Tend learned</h2><span className="desc">{openCount ? `${openCount} to review` : 'All reviewed'}</span></div>
      <p className="desc" style={{ fontSize: 13, marginBottom: 4 }}><span className="tnum">{s.day === 0 ? 'Mon, setup' : `${DAYS[s.day].slice(0, 3)}, 06:00`}</span> {s.day === 0 ? 'From setting up your workflows.' : 'From yesterday\u2019s work.'} Nothing changes until you accept.</p>
      {improve.length ? improve.map((x) => <SuggestionItem key={x.id} x={{ id: x.id, kind: x.kind, title: x.title, detail: x.detail, tag: x.tag, status: x.status, result: x.result, apply: x.apply }} chatId={x.apply === 'skill' ? halden?.id ?? null : null} />)
        : <p className="desc" style={{ fontSize: 13.5 }}>Tend reads each day&rsquo;s work and suggests fixes here: a skill fix, a preference, an input to add.</p>}
    </section>
  );

  const lessonCard = lesson && (
    <section className="panel lesson" aria-label="Next lesson">
      <div className="qh" style={{ margin: '0 0 6px' }}><h2>Next lesson</h2><span className="desc tnum">{lesson.done} of 8 · {levelFor(lesson.done)}</span></div>
      <div className="lessonbar"><i style={{ width: `${(lesson.done / 8) * 100}%` }} /></div>
      <span className="kicker" style={{ display: 'block', marginTop: 10 }}>{lesson.kind}</span>
      <h3 style={{ margin: '4px 0 4px' }}>{lesson.title}</h3>
      <p className="desc" style={{ fontSize: 13.5 }}>{lesson.why}</p>
      {lessonBtn && <div style={{ marginTop: 10 }}>{'taskId' in lessonBtn ? <TaskButton taskId={lessonBtn.taskId} label={lessonBtn.label} /> : <Link className="btn" href={lessonBtn.href}>{lessonBtn.label}</Link>}</div>}
      <LessonList lessons={LESSONS.map((l) => ({ n: l.n, title: l.title, kind: l.kind, done: lessonsDone.has(l.n), next: l.n === lesson.n }))} />
    </section>
  );

  const progressRow = prog && (
    <section className="progress" aria-label="Your progress">
      <div className="qh"><h2>Your progress</h2><span className="desc">Only you see these</span></div>
      <div className="ptiles">
        <div className="ptile"><b className="num"><CountUp text={`${prog.minutes} min`} /></b><span>with Tend today</span><small>{prog.minutes > prog.usual ? `Above your usual ${prog.usual} min` : prog.minutes === prog.usual ? 'Same as your usual' : `Your usual is ${prog.usual} min`}</small></div>
        <div className="ptile"><b className="num withring"><Ring done={prog.inUse} total={prog.workflows} size={22} />{prog.inUse} of {prog.workflows}</b><span>workflows in use this week</span><small>Run at least once</small></div>
        <div className="ptile"><b className="num"><CountUp text={String(prog.fixes)} /></b><span>fix{prog.fixes === 1 ? '' : 'es'} you taught Tend</span><small>{prog.fixes ? 'Now part of the skill for everyone' : signals.improvementOpen ? 'A fix from your correction is ready' : signals.corrected ? 'Your correction becomes a fix overnight' : 'Correct a result to teach one'}</small></div>
        <div className="ptile"><b className={prog.percentile ? 'num' : undefined}>{prog.percentile ? `Top ${prog.percentile}%` : 'Getting started'}</b><span>{prog.percentile ? 'most active in Operations this week' : 'where you stand shows here'}</span><small>{prog.percentile ? 'Private to you' : 'Once you\u2019re in the top half'}</small></div>
      </div>
    </section>
  );

  return (
    <div className="scrollarea"><div className="wrap wide">
      <header className="dothero"><DotField />
        <p className="kicker">{DAYS[s.day]} · {s.persona.role}</p>
        <h1 className="hello">{s.day === 0 ? 'Good morning' : 'Morning'}, {s.persona.first}</h1>
        <p className="sub">{sentence}{lesson?.action ? ` Next lesson: ${lesson.title.charAt(0).toLowerCase() + lesson.title.slice(1)}.` : ''}</p>
      </header>
      {!s.onboarded && <section className="panel trustask setupbar" aria-label="Set up Tend for your work"><div><h2>Set up Tend for your work</h2><p className="desc">Connect, check the work Tend found, and see how it works. About two minutes.</p></div><Link className="btn pri" href="/onboarding">Set up my workflows</Link></section>}
      <StartComposer data={composer} placeholder="Ask anything, or type @ to run a workflow" down />
      {progressRow}
      {alex && (
        <section className="progress" aria-label="Operations this week">
          <div className="qh"><h2>Operations this week</h2><span className="desc">Team totals only, never one person&rsquo;s numbers</span></div>
          <div className="ptiles">
            {TEAM_TILES.map(([n, l, sm]) => <div className="ptile" key={l}><b className="num"><CountUp text={String(n)} /></b><span>{l}</span><small>{sm}</small></div>)}
          </div>
        </section>
      )}
      <div className="homelay">
        <div className="homemain">{today}</div>
        <aside className="homerail" aria-label="Lessons and suggestions">
          {sarah && <AutoRunAsk ask={askAuto} />}
          {lessonCard}
          {learned}
          {pick && (
            <section className="panel featured" aria-label={`Featured for ${s.persona.team}`}>
              <div className="qh" style={{ margin: '0 0 4px' }}><h2>Featured for {s.persona.team}</h2><span className="desc">Picked by Core AI</span></div>
              <div className="featrow">
                <span className="ic av" style={{ borderRadius: 8 }}><Icon name="leaf" /></span>
                <div><b>{pick.name}</b><span className="desc">{pick.description}</span></div>
              </div>
              <div style={{ marginTop: 10 }}>{pickTask ? <TaskButton taskId={pickTask.id} label="Try it now" /> : <Link className="btn" href={skillPath(pick.id)}>See the skill</Link>}</div>
            </section>
          )}
          {alex && (
            <section className="panel" aria-label="Where people get stuck">
              <h2>Where people get stuck</h2>
              <p className="desc" style={{ margin: '2px 0 10px', fontSize: 13 }}>Why Lantern opened this week, across Operations. Never anyone&rsquo;s preferences or memories.</p>
              {stuckRows(stuckForkLine(forker, s.personaId, s.picks.Operations === 'license')).map(([n, a, fix]) => (
                <div key={n} style={{ marginBottom: 10 }}><div className="frow" style={{ gridTemplateColumns: 'minmax(0,1fr) 80px 40px', marginBottom: 2 }}><span>{n}</span><span className="track"><i style={{ width: (a / 14) * 100 + '%' }} /></span><span className="n">{a}</span></div><small className="desc">{fix}</small></div>
              ))}
            </section>
          )}
          {alex && (
            <section className="panel" aria-label="Lessons across Operations">
              <h2>Lessons across Operations</h2>
              <p className="desc" style={{ margin: '2px 0 10px', fontSize: 13 }}>People who finished each lesson, of 41 using Tend</p>
              {LESSONS.map((l, i) => (
                <div className="frow" key={l.n} style={{ gridTemplateColumns: 'minmax(0,1fr) 80px 40px', marginBottom: 6 }}><span style={{ fontSize: 13 }}>{l.n}. {l.title}</span><span className="track"><i style={{ width: (TEAM_LESSONS[i] / 41) * 100 + '%' }} /></span><span className="n">{TEAM_LESSONS[i]}</span></div>
              ))}
              <p className="desc" style={{ fontSize: 12.5, marginTop: 6 }}>The biggest drop is at lesson 4: people accept, but don&rsquo;t correct. That&rsquo;s where the learning loop starts.</p>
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
      {cloud.length > 0 && <WorkCloud items={cloud} day={s.day} />}
      {!alex && <p className="demo" style={{ marginTop: 14 }}>Sources are Outlook, Teams, the fund ledger and ServiceNow. Sample data: the Northbridge statement (Monday), Halden statement (Tuesday) and Larch Mining corporate action (Wednesday) run end to end.</p>}
    </div></div>
  );
}

export default function Home() {
  return <Suspense fallback={<PageLoading />}><HomeView /></Suspense>;
}
