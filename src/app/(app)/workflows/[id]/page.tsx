import { PageLoading } from '@/components/page-loading';
import { Fragment, Suspense } from 'react';
import Link from 'next/link';
import { SuggestionItem } from '@/components/improve-client';
import { FlowEditor } from '@/components/flow-editor';
import { notFound } from 'next/navigation';
import { getSession, DAYS } from '@/lib/session';
import { WfLantern, type WfLanternData } from '@/components/wf-lantern';
import { workflowDetail, weekFor, tasksFor, matchesWaiting, type RunSummary } from '@/lib/queries';
import { coverage } from '@/lib/stats';
import { Icon } from '@/components/icon';
import { SrcTag } from '@/components/src-tag';
import { RecentRuns, PrefsPanel, ShareButton, type RunRow } from '@/components/workflow-detail-client';
import { WfTabs, InputRules, PrepareAhead } from '@/components/wf-tabs';
import { skillVersions, chats } from '@/db/schema';
import { inArray, desc, and, eq } from 'drizzle-orm';
import { summariseRun } from '@/lib/run-summary';
import { wfPath, skillPath, wfId } from '@/lib/slugs';
import { Ring } from '@/components/ring';
import { versionLabel } from '@/lib/version-status';

const WHO: Record<string, [string, string]> = { tend: ['Tend', 'tend'], skill: ['Skill', 'skill'], you: ['You', 'you'], gap: ['No skill yet', 'gap'] };
const STEP_ICON: Record<string, string> = { tend: 'spark', skill: 'leaf', you: 'users', gap: 'plus' };
const OUT: Record<string, [string, string]> = { good: ['Ran well', 'ok'], fixed: ['Needed a fix', 'warn'], issue: ['Open problem', 'bad'], wait: ['Needs you', 'wait'] };
const vs = (n: number) => `v1.${n}`;

async function View({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string; tab?: string }> }) {
  const id = wfId((await params).id);
  const sp = await searchParams;
  const s = await getSession();
  const d = await workflowDetail(s.db, id, s.personaId, s.day);
  if (!d) notFound();
  // A colleague who runs this workflow (Mike runs Daily cash breaks for Fund C) reads its steps and settings; only the owner changes them.
  const readOnlyFor = d.own ? null : (d.ownerFirst ?? 'its owner');
  const editing = sp.edit === '1' && d.own;
  const week = await weekFor(s.db, s.personaId);
  const { w, steps, skills, props } = d;
  const firstSkill = steps.find((x) => x.kind === 'skill')?.skillId ?? null;
  const c = coverage({ ...w, firstSkill }, week);
  // This week's runs carry no saved summary: read it from what the runner saved, and link each to its chat.
  const liveIds = d.runs.filter((r) => !r.summary).map((r) => r.id);
  const chatRows = liveIds.length ? await s.db.select({ id: chats.id, runId: chats.runId }).from(chats).where(and(inArray(chats.runId, liveIds), eq(chats.personaId, s.personaId))) : [];
  const chatFor = new Map(chatRows.map((c) => [c.runId, c.id]));
  const runs: RunRow[] = d.runs.map((r) => {
    const when = r.whenLabel ?? (r.day != null && r.day >= 0 ? (DAYS[r.day] ?? 'This week') : '');
    if (!r.summary) {
      const v = summariseRun(r, w.inputs.length);
      return { id: r.id, title: r.title, when, auto: r.auto, ...v, dur: '', chatId: chatFor.get(r.id) ?? null };
    }
    const sm = r.summary as RunSummary;
    return { id: r.id, title: r.title, when, auto: r.auto, outcome: r.outcome ?? 'good', result: sm.result ?? 'Finished', inputs: sm.inputs ?? null, steps: sm.steps ?? [], dur: sm.dur ?? '', why: sm.why ?? '', cat: sm.cat ?? null, chatId: null };
  });
  const counts = { good: 0, fixed: 0, issue: 0, wait: 0 } as Record<string, number>;
  runs.forEach((r) => { counts[r.outcome] = (counts[r.outcome] ?? 0) + 1; });
  // Coverage can show Tend already did this period's work before any run is kept here (the Workflows list says "Ran this week"): don't also say "No runs yet".
  const period = w.perWeek ? 'this week' : 'this month';
  const ranBefore = !runs.length && c[0] > 0;
  const emptyRuns = ranBefore ? `Ran ${period}, ${c[0]} of ${c[1]} done with Tend. Its runs show here from the next one.` : undefined;
  const bad = runs.filter((r) => r.outcome === 'fixed' || r.outcome === 'issue');
  const openProps = props.filter((p) => p.status === 'open');
  const tsReq = props.some((p) => p.id === 'w-ts' && p.status === 'accepted');
  const nda = skills.nda;
  const rules = w.rules.concat(w.id === 'nda' && nda && nda.liveVersion >= 5 ? ['Changed settlement instructions go to Treasury to verify (from v1.5)'] : []);
  const coupa = !!s.access.coupa;
  const stepSkills = steps.map((x) => x.skillId).filter((x): x is string => !!x && !!skills[x]);
  // Seeded versions share one insert time, so order by the skill's place in the flow, then newest version first.
  const history = (stepSkills.length ? await s.db.select().from(skillVersions).where(inArray(skillVersions.skillId, stepSkills)).orderBy(desc(skillVersions.createdAt)) : [])
    .sort((a, b) => stepSkills.indexOf(a.skillId) - stepSkills.indexOf(b.skillId) || b.version - a.version);
  // The autonomy path: review everything at the end, then only exceptions, then on its own.
  const stop = w.id === 'nda' && s.autoRun ? 2 : 0;
  const ndaNew = w.id === 'nda' && (nda?.liveVersion ?? 3) >= 4;
  const suggestedRule = d.own && w.id === 'nda' && s.day >= 2 && !w.inputRules.some((r) => /07:30/.test(r.text)) ? 'Wait until 07:30 for the EUR statement: on Tuesday it arrived after the run started.' : null;

  // Lantern for this workflow: what's stuck (from runs and suggestions, no model), what to do, and where to learn more.
  // What needs her now comes first: an open problem, then runs waiting for her. A run that needed a fix and was learned from needs nothing.
  const issue = runs.find((r) => r.outcome === 'issue');
  const waits = runs.filter((r) => r.outcome === 'wait');
  // Today's statements a skill matched without a run (the matches Tend made on its own, a statement opened by hand) wait
  // for her too, though the runs never list them.
  const answers = matchesWaiting(await tasksFor(s.db, s.personaId, s.day, s.autoRun, { inProgress: true }), w.id, stepSkills, new Set(chatFor.values()));
  const waitCount = waits.length + answers.length;
  const answerHref = (a: (typeof answers)[number]) => (a.chatId ? `/chat/${a.chatId}` : '/');
  const lastFix = bad.find((r) => r.outcome === 'fixed');
  // Seeded titles already carry the day ("Halden statement, Thursday"); runs made in the demo don't.
  const named = (r: RunRow) => (r.when && !r.title.includes(',') ? `${r.title}, ${r.when}` : r.title);
  const skillLink = stepSkills[0] ? { label: `What ${skills[stepSkills[0]].name} is good at, and not for`, href: skillPath(stepSkills[0]) } : null;
  const fixTodo = [...(suggestedRule ? [{ label: 'Add the 07:30 input rule', href: wfPath(w.id, '?tab=settings') }] : []), { label: 'See the runs', href: wfPath(w.id, '?tab=runs') }, ...(openProps.length ? [{ label: `Review ${openProps.length} suggestion${openProps.length > 1 ? 's' : ''}`, href: wfPath(w.id, '?tab=improve') }] : [])];
  const learnLinks = [{ label: 'Inputs and rules for this workflow', href: wfPath(w.id, '?tab=settings') }, ...(skillLink ? [skillLink] : [])];
  // A step with no skill (the corporate action before the fork, a workflow made from a procedure) stops every run there.
  // The flow offers the skill; Lantern must say so instead of "Run it now".
  const gapAt = steps.findIndex((x) => !(x.kind in WHO) || x.kind === 'gap' || (x.kind === 'skill' && !(x.skillId && skills[x.skillId])));
  const gapStep = gapAt >= 0 ? steps[gapAt] : null;
  const makeSkill = { label: w.id === 'lic' ? 'Fork a skill for this step' : 'Create a skill for this step', href: `/skills/new${w.id === 'lic' ? '?fork=nda' : ''}` };
  const lantern: WfLanternData = issue ? {
    head: 'Something needs you here', dot: true,
    happened: `${named(issue)}: ${issue.why || issue.cat || 'a problem is still open'}`,
    todo: fixTodo,
    why: suggestedRule ?? 'Problems that repeat become rules or skill fixes. Each fix is re-tested on saved answers before it goes live.',
    learn: learnLinks, ask: `/chat?workflow=${w.id}`,
  } : waitCount ? {
    head: waitCount > 1 ? `${waitCount} ${waits.length ? 'runs' : 'matches'} are waiting for you` : waits.length ? 'A run is waiting for you' : 'A match is waiting for you', dot: true,
    happened: waits.length
      ? `${named(waits[0])}. ${waits[0].result}.${[waits.length > 1 ? ` ${waits.length - 1} more in the runs.` : '', answers.length ? ` ${answers.length} more on Today.` : ''].join('')}`
      : `${answers[0].title}. ${answers[0].result}.${answers.length > 1 ? ` ${answers.length - 1} more on Today.` : ''}`,
    todo: [...(waits.length ? (waits[0].chatId ? [{ label: 'Open the chat', href: `/chat/${waits[0].chatId}` }] : []) : [{ label: answers[0].chatId ? 'Open the chat' : 'Review it on Today', href: answerHref(answers[0]) }]), ...fixTodo],
    why: suggestedRule ?? 'Every run stops for your review at the end, and earlier when an input is missing or a rule holds it. Nothing goes out until you accept it.',
    learn: learnLinks, ask: `/chat?workflow=${w.id}`,
  } : gapStep ? {
    head: 'A step has no skill yet', dot: false,
    happened: `Step ${gapAt + 1}, ${gapStep.name}, has no skill yet, so a run would stop there and ask for one.${w.id === 'lic' ? ' Forking Match and explain cash breaks covers most of it.' : ''}`,
    todo: [makeSkill, ...(runs.length ? [{ label: 'See the runs', href: wfPath(w.id, '?tab=runs') }] : [])],
    why: 'Tend does a step only with a skill that says how: it doesn\u2019t guess at work it hasn\u2019t been taught. Runs with the new skill still stop for your review at the end.',
    learn: learnLinks, ask: `/chat?workflow=${w.id}`,
  } : lastFix || suggestedRule ? {
    head: 'Nothing is stuck', dot: !!suggestedRule,
    happened: `No open problems.${lastFix ? ` The last run that needed a fix: ${named(lastFix)}. ${lastFix.why || ''}`.trimEnd() : ''}`,
    todo: fixTodo,
    why: suggestedRule ?? 'Problems that repeat become rules or skill fixes. Each fix is re-tested on saved answers before it goes live.',
    learn: learnLinks, ask: `/chat?workflow=${w.id}`,
  } : {
    head: runs.length || ranBefore ? 'Nothing is stuck' : 'Before the first run', dot: false,
    happened: runs.length ? `${w.name} ran ${runs.length === 1 ? 'once' : `${runs.length} times`} recently with no open problems. ${c[0]} of ${c[1]} done with Tend ${period}.` : ranBefore ? `${w.name} ran ${period} with no open problems: ${c[0]} of ${c[1]} done with Tend. Its runs show here from the next one.` : `${w.name} hasn\u2019t run yet. Its first run stops at the end for your review.`,
    todo: [{ label: 'Run it now', href: `/chat?workflow=${w.id}` }, { label: 'See what it learned', href: wfPath(w.id, '?tab=improve') }],
    why: 'Lantern opens by itself in a chat when a run stops or an input is missing. Here it explains the workflow as a whole.',
    learn: [{ label: 'Inputs and rules for this workflow', href: wfPath(w.id, '?tab=settings') }, ...(skillLink ? [skillLink] : [])], ask: `/chat?workflow=${w.id}`,
  };

  return (
    <div className="scrollarea"><div className="wrap wide">
      <Link className="btn ghost" style={{ paddingLeft: 0 }} href="/workflows">All workflows</Link>
      <div className="wfdhead">
        <span className="wfic"><Icon name="flow" /></span>
        <div style={{ flex: 1, minWidth: 0 }}><h1>{w.name}{w.isNew && <> <span className="pill">New this month</span></>}</h1><p className="sub" style={{ margin: '2px 0 0' }}>{w.description}</p></div>
        <WfLantern data={lantern} />
        <ShareButton />
        <Link className="btn pri" href={`/chat?workflow=${w.id}`}><Icon name="send" /> Run workflow</Link>
      </div>
      <div className="autopath" role="region" aria-label="Autonomy path">
        <span className="kicker">Autonomy path</span>
        {['Review at the end', 'Review exceptions only', 'On its own'].map((l, i) => <span key={l} className={'apstop' + (i === stop ? ' on' : i < stop ? ' done' : '')}><i />{l}</span>)}
        <span className="desc" style={{ marginLeft: 'auto' }}>{stop === 2 ? 'Runs when statements arrive. You still clear every break.' : 'One checkpoint, at the end. It moves as trust grows.'}</span>
      </div>

      <div className="hband">
        {runs.length ? (
          <>
            <div className="hbstrip" aria-label="Recent runs, oldest to newest">{runs.slice().reverse().map((r) => <i key={r.id} className={OUT[r.outcome]?.[1]} title={`${r.title}: ${OUT[r.outcome]?.[0]}`} />)}</div>
            <div className="hbstat"><b>{counts.good}</b><span>ran well</span></div>
            <div className="hbstat"><b>{counts.fixed}</b><span>needed a fix</span></div>
            <div className={'hbstat' + (counts.issue ? ' badtxt' : '')}><b>{counts.issue}</b><span>open problem{counts.issue === 1 ? '' : 's'}</span></div>
          </>
        ) : <span className="desc">{ranBefore ? `Ran ${period}.` : 'No runs yet.'}</span>}
        {waitCount > 0 && <Link className="hbstat hbwait" href={waitCount === 1 ? (waits.length ? (waits[0].chatId ? `/chat/${waits[0].chatId}` : wfPath(w.id, '?tab=runs')) : answerHref(answers[0])) : waits.length ? wfPath(w.id, '?tab=runs') : '/'}><b>{waitCount}</b><span>{waitCount === 1 ? 'needs you' : 'need you'}</span></Link>}
        <div className="hbstat"><b className="withring"><Ring done={c[0]} total={c[1]} size={22} />{c[0]} of {c[1]}</b><span>{w.perWeek ? 'this week' : 'this month'} with Tend</span></div>
        {w.timeWith && !/^[\u2014-]$/.test(w.timeWith) ? <div className="hbstat"><b>{w.timeWith}</b><span>typical{w.timeBefore ? `, was ${w.timeBefore}` : ''}</span></div> : w.timeBefore ? <div className="hbstat"><b>{w.timeBefore}</b><span>by hand, each time</span></div> : null}
      </div>

      <div className="wfdgrid">
        <div className="wfdmain">
          <section className="panel flowpanel" aria-label="How it works">
            <div className="qh" style={{ margin: 0 }}><h2>How it works</h2>{readOnlyFor ? <span className="desc">{readOnlyFor}’s workflow</span> : !editing && <Link className="btn ghost sm" href={wfPath(w.id, '?edit=1')}>Edit steps</Link>}</div>
            <p className="sub">What happens on every run, in order.</p>
            <div className="flegend"><span><span className="fnode xs tend"><Icon name="spark" /></span>Tend, automatically</span><span><span className="fnode xs skill"><Icon name="leaf" /></span>A skill</span><span><span className="fnode xs you"><Icon name="users" /></span>You</span><span><span className="gatechip">Waits</span>Pauses for you</span></div>
            {editing ? <FlowEditor workflowId={w.id} skills={Object.values(skills).map((k) => ({ id: k.id, name: k.name }))} initial={steps.map((x) => ({ name: x.name, kind: x.kind, skillId: x.skillId, description: x.description ?? '', whenText: x.whenText ?? '', produces: x.produces ?? '', gate: x.gate }))} /> : (
            <div className="flow">
              <div className="fstart"><span className="fnode start"><Icon name="send" /></span><div className="fbody"><span className="fkind">Starts when</span>
                {w.sources.map((x, i) => <div className="fsrc" key={i}><SrcTag app={x.app} where={x.where} /><span className="desc">{x.what}</span>{x.app === 'coupa' && !coupa && <Link className="btn ghost sm" href="/access">Connect</Link>}</div>)}
                <div className="fsrc"><span className="srctag"><Icon name="chat" /> Or you run it</span><span className="desc">From chat, Home, or the Run button</span></div>
              </div></div>
              {steps.map((st, i) => {
                const k = st.kind in WHO ? st.kind : 'gap';
                const gather = st.kind === 'tend' && /^Gather/i.test(st.name);
                const sk = st.skillId ? skills[st.skillId] : null;
                return (
                  <Fragment key={st.id}>
                    {i === 0 && <div className="fline" />}
                    <div className={'fstep ' + k + (gather ? ' gather' : '')} data-step={i + 1}>
                      <span className={'fnode ' + k}><Icon name={gather ? 'check' : STEP_ICON[k]} /></span>
                      <div className="fbody">
                        <div className="ftop"><span className="fnum">Step {i + 1}</span><span className={'who ' + k}>{gather ? 'Tend checks' : WHO[k][0]}</span>{st.whenText && <span className="fwhen">{st.whenText}</span>}</div>
                        <b className="fname">{st.name}{/Treasury/.test(st.name) && <span className="newmark">New in v1.5</span>}</b>
                        {st.description && <span className="desc">{st.description}</span>}
                        {gather && w.inputs.length > 0 && (
                          <div className="finputs">
                            {w.inputs.map((inp) => {
                              const r = tsReq && /EUR statement/.test(inp.name) ? 'Required' : inp.required;
                              return <span key={inp.name} className={'inchip' + (r === 'Required' ? ' req' : '')} title={inp.from}><b>{inp.name}</b> {inp.format}. {r}{inp.name === 'Cash ledger' && !coupa ? ', asks you (ledger not connected)' : ''}</span>;
                            })}
                            <span className="desc" style={{ fontSize: 12.5, width: '100%' }}>Missing something required? It stops and asks you. Something optional? It carries on and marks what it couldn’t check.</span>
                          </div>
                        )}
                        <div className="fmeta">
                          {sk && <Link className="skillchip" href={skillPath(sk.id)}><Icon name="leaf" /> {sk.name} {vs(sk.liveVersion)}</Link>}
                          {sk?.id === 'nda' && ndaNew && <span className="newmark">New in {vs(sk.liveVersion)}: checks for an FX fee before calling a break timing</span>}
                          {(k === 'gap' || (k === 'skill' && !sk)) && <Link className="btn sm" href={makeSkill.href}>{makeSkill.label}</Link>}
                          {st.produces && <span className="fout">Produces: {st.produces}</span>}
                        </div>
                      </div>
                    </div>
                    {st.gate && st.kind !== 'you' && !gather && <div className="fgate"><span>Waits for your OK</span></div>}
                    <div className="fline" />
                  </Fragment>
                );
              })}
              <div className="fend"><span className="fnode end"><Icon name="check" /></span><div className="fbody"><span className="fkind">You get</span><span>{w.output}</span></div></div>
            </div>
            )}
          </section>
        </div>

        <div className="wfdside">
          <WfTabs tabs={[
            { key: 'overview', label: 'Overview', node: (
              <>
                <section className={'panel' + (bad.some((r) => r.outcome === 'issue') || openProps.length ? ' attn' : '')} aria-label="Needs attention">
                  <div className="qh" style={{ margin: 0 }}><h2>Needs attention</h2>{openProps.length > 0 && <Link className="linkbtn" href={wfPath(w.id, '?tab=improve')}>Review {openProps.length} suggestion{openProps.length > 1 ? 's' : ''}</Link>}</div>
                  {bad.length > 0 ? bad.slice(0, 3).map((r) => <div className="badrow" key={r.id}><span className={'dot ' + OUT[r.outcome]?.[1]} /><div><b>{r.title}</b> <span className="pill warnpill">{r.cat || OUT[r.outcome]?.[0]}</span><p className="desc" style={{ fontSize: 13, marginTop: 2 }}>{r.why}</p></div></div>) : openProps.length ? <p className="desc" style={{ fontSize: 13 }}>No problems in recent runs.</p> : <p className="desc" style={{ fontSize: 13 }}>Nothing right now.</p>}
                </section>
                <RecentRuns runs={runs.slice(0, 3)} empty={emptyRuns} />
              </>
            ) },
            { key: 'runs', label: `Runs (${runs.length})`, node: <RecentRuns runs={runs} empty={emptyRuns} /> },
            { key: 'improve', label: 'Improve', node: (
              <>
                <section className="panel" aria-label="For everyone">
                  <h2>For everyone</h2><p className="sub">Changes to the workflow or its skill. Each is re-tested on saved answers first.</p>
                  {props.length === 0 && <p className="desc" style={{ fontSize: 13 }}>No suggestions right now. Tend looks again after each day.</p>}
                  {props.map((x) => <SuggestionItem key={x.id} x={{ id: x.id, kind: x.kind, title: x.title, detail: x.detail, tag: x.tag, status: x.status, result: x.result ?? (x.status === 'accepted' ? 'Done. The workflow is updated.' : x.status === 'rejected' ? 'Not applied.' : null), apply: x.apply }} />)}
                </section>
                <PrefsPanel workflowId={w.id} own={d.prefs.map((p) => ({ id: p.id, text: p.text, source: p.source, when: p.whenLabel }))} skillPrefs={d.facts.map((f) => ({ id: f.id, text: f.text, source: f.source, skill: skills[f.skillId!]?.name ?? f.skillId!, learned: f.status === 'learned', conflict: f.conflict }))} />
                <section className="panel" aria-label="History">
                  <h2>History</h2><p className="sub">Every version of the skills in this workflow</p>
                  {history.map((v) => <div className="lrow" key={v.id}><span className="t"><b>{skills[v.skillId]?.name} {vs(v.version)}</b><br /><small>{v.change.replace(/\.$/, '')}. {v.source}{v.whenLabel ? `, ${v.whenLabel}` : ''}</small></span><span className={'pill' + (v.status === 'live' ? ' on' : '')}>{versionLabel(v.status)}</span></div>)}
                  {history.length === 0 && <p className="desc" style={{ fontSize: 13 }}>{gapStep ? 'No skill versions yet: a step still needs a skill.' : 'No skill versions yet.'}</p>}
                </section>
              </>
            ) },
            { key: 'settings', label: 'Settings', node: (
              <>
                {readOnlyFor && <div className="callout" role="note"><b>{readOnlyFor}’s workflow</b><span>Only {readOnlyFor}, who owns it, can change its steps and settings. You can still run it, and add your own preferences under Improve.</span></div>}
                <PrepareAhead workflowId={w.id} on={w.prepareAhead} readOnlyFor={readOnlyFor} />
                <InputRules workflowId={w.id} rules={w.inputRules} suggested={suggestedRule} readOnlyFor={readOnlyFor} />
                {rules.length > 0 && (
                  <section className="panel" aria-label="Rules"><h2>Limits</h2><p className="sub">Every run follows these</p>
                    {rules.map((r) => <div className="rulerow" key={r}><Icon name="shield" /> <span>{r}</span></div>)}
                  </section>
                )}
              </>
            ) },
          ]} />
        </div>
      </div>
    </div></div>
  );
}

export default function Page(props: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string; tab?: string }> }) {
  return <Suspense fallback={<PageLoading />}><View params={props.params} searchParams={props.searchParams} /></Suspense>;
}
