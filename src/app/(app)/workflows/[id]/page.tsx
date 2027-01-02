import { PageLoading } from '@/components/page-loading';
import { Fragment, Suspense } from 'react';
import Link from 'next/link';
import { SuggestionItem } from '@/components/improve-client';
import { FlowEditor } from '@/components/flow-editor';
import { notFound } from 'next/navigation';
import { getSession, DAYS } from '@/lib/session';
import { WfLantern } from '@/components/wf-lantern';
import { workflowLantern } from '@/lib/wf-lantern';
import { workflowDetail, weekFor, tasksFor, matchesWaiting, type RunSummary } from '@/lib/queries';
import { coverage } from '@/lib/stats';
import { Icon } from '@/components/icon';
import { SrcTag } from '@/components/src-tag';
import { RecentRuns, PrefsPanel, ShareButton, type RunRow } from '@/components/workflow-detail-client';
import { WfTabs, InputRules, PrepareAhead, OnItsOwn } from '@/components/wf-tabs';
import { onItsOwnOffered } from '@/lib/autonomy';
import { skillVersions, chats } from '@/db/schema';
import { inArray, desc, and, eq } from 'drizzle-orm';
import { summariseRun } from '@/lib/run-summary';
import { wfPath, skillPath, wfId } from '@/lib/slugs';
import { Ring } from '@/components/ring';
import { versionLabel } from '@/lib/version-status';
import { ruleToSuggest } from '@/lib/eur-wait';
import { learnedIn } from '@/lib/skills/lessons';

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
      const v = summariseRun(r, w.inputs.length, readOnlyFor);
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
  const nda = skills.nda;
  // What the cash skill has learned comes from its rules, not its version: a flag alone makes v1.4 the Treasury lesson.
  const learned = w.id === 'nda' && nda ? await learnedIn(s.db, 'nda') : { fx: null, ssi: null };
  const rules = w.rules.concat(learned.ssi ? [`Changed settlement instructions go to Treasury to verify (from ${vs(learned.ssi)})`] : []);
  const coupa = !!s.access.coupa;
  const stepSkills = steps.map((x) => x.skillId).filter((x): x is string => !!x && !!skills[x]);
  // Seeded versions share one insert time, so order by the skill's place in the flow, then newest version first.
  const history = (stepSkills.length ? await s.db.select().from(skillVersions).where(inArray(skillVersions.skillId, stepSkills)).orderBy(desc(skillVersions.createdAt)) : [])
    .sort((a, b) => stepSkills.indexOf(a.skillId) - stepSkills.indexOf(b.skillId) || b.version - a.version);
  // The autonomy path: review everything at the end, then only exceptions, then on its own.
  const stop = w.id === 'nda' && s.autoRun ? 2 : 0;
  // Not offered once Tend already waits for the EUR statement: the rule, the accepted suggestion or the wrap-up's "Make it required".
  const suggestedRule = ruleToSuggest(w, d.own, s.day);

  // Today's statements a skill matched without a run (the matches Tend made on its own, a statement opened by hand) wait
  // for her too, though the runs never list them.
  const answers = matchesWaiting(await tasksFor(s.db, s.personaId, s.day, s.autoRun, { inProgress: true }), w.id, stepSkills, new Set(chatFor.values()));
  const gapAt = steps.findIndex((x) => !(x.kind in WHO) || x.kind === 'gap' || (x.kind === 'skill' && !(x.skillId && skills[x.skillId])));
  const gapStep = gapAt >= 0 ? steps[gapAt] : null;
  const makeSkill = { label: w.id === 'lic' ? 'Fork a skill for this step' : 'Create a skill for this step', href: `/skills/new${w.id === 'lic' ? '?fork=nda' : ''}` };
  const waits = runs.filter((r) => r.outcome === 'wait');
  const waitCount = waits.length + answers.length;
  const answerHref = (a: (typeof answers)[number]) => (a.chatId ? `/chat/${a.chatId}` : '/');
  const lantern = workflowLantern({
    workflow: w, runs, answers, openSuggestions: openProps.length, suggestedRule,
    gap: gapStep ? { at: gapAt, name: gapStep.name } : null,
    skillLink: stepSkills[0] ? { label: `What ${skills[stepSkills[0]].name} is good at, and not for`, href: skillPath(stepSkills[0]) } : null,
    coverage: [c[0], c[1]], period, ranBefore,
  });

  return (
    <div className="scrollarea"><div className="wrap wide">
      <Link className="btn ghost" style={{ paddingLeft: 0 }} href="/workflows">All workflows</Link>
      <div className="wfdhead">
        <span className="wfic"><Icon name="flow" /></span>
        <div style={{ flex: 1, minWidth: 0 }}><h1>{w.name}{w.isNew && <> <span className="pill">New this month</span></>}</h1><p className="sub" style={{ margin: '2px 0 0' }}>{w.description}</p></div>
        <WfLantern data={lantern} workflowId={w.id} />
        <ShareButton />
        <Link className="btn pri" href={`/chat?workflow=${w.id}`}><Icon name="send" /> Run workflow</Link>
      </div>
      <div className="autopath" role="region" aria-label="Autonomy path">
        <span className="kicker">Autonomy path</span>
        {['Review at the end', 'Review exceptions only', 'On its own'].map((l, i) => <span key={l} className={'apstop' + (i === stop ? ' on' : i < stop ? ' done' : '')}><i />{l}</span>)}
        <span className="desc" style={{ marginLeft: 'auto' }}>{stop === 2 ? 'Runs when statements arrive. You still clear every break.' : 'One checkpoint, at the end. It moves as trust grows.'}{w.id === 'nda' && !readOnlyFor && <> <Link href={wfPath(w.id, '?tab=settings')}>Change it in Settings</Link></>}</span>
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
                const gather = st.kind === 'tend' && /^Gather/i.test(st.name);
                const sk = st.skillId ? skills[st.skillId] : null;
                // A skill step naming a skill not made yet (the corporate action before the fork) reads as the gap it is, not "Skill".
                const k = st.kind in WHO && !(st.kind === 'skill' && !sk) ? st.kind : 'gap';
                return (
                  <Fragment key={st.id}>
                    {i === 0 && <div className="fline" />}
                    <div className={'fstep ' + k + (gather ? ' gather' : '')} data-step={i + 1}>
                      <span className={'fnode ' + k}><Icon name={gather ? 'check' : STEP_ICON[k]} /></span>
                      <div className="fbody">
                        <div className="ftop"><span className="fnum">Step {i + 1}</span><span className={'who ' + k}>{gather ? 'Tend checks' : WHO[k][0]}</span>{st.whenText && <span className="fwhen">{st.whenText}</span>}</div>
                        <b className="fname">{st.name}{w.id === 'nda' && /Treasury/.test(st.name) && <span className="newmark">{learned.ssi ? `New in ${vs(learned.ssi)}` : 'New'}</span>}</b>
                        {st.description && <span className="desc">{st.description}</span>}
                        {gather && w.inputs.length > 0 && (
                          <div className="finputs">
                            {w.inputs.map((inp) => {
                              // Accepting the night's "Wait until 07:30" (or the wrap-up's Make it required) writes Required here; a
                              // suggestion settled by the 07:30 rule is accepted too but leaves the input as it was.
                              const r = inp.required;
                              return <span key={inp.name} className={'inchip' + (r === 'Required' ? ' req' : '')} title={inp.from}><b>{inp.name}</b> {inp.format}. {r}{inp.name === 'Cash ledger' && !coupa ? ', asks you (ledger not connected)' : ''}</span>;
                            })}
                            <span className="desc" style={{ fontSize: 12.5, width: '100%' }}>Missing something required? It stops and asks you. Something optional? It carries on and marks what it couldn’t check.</span>
                          </div>
                        )}
                        <div className="fmeta">
                          {sk && <Link className="skillchip" href={skillPath(sk.id)}><Icon name="leaf" /> {sk.name} {vs(sk.liveVersion)}</Link>}
                          {sk?.id === 'nda' && learned.fx && <span className="newmark">New in {vs(sk.liveVersion)}: checks for an FX fee before calling a break timing</span>}
                          {k === 'gap' && <Link className="btn sm" href={makeSkill.href}>{makeSkill.label}</Link>}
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
                <section className={'panel' + (gapStep || bad.some((r) => r.outcome === 'issue') || openProps.length ? ' attn' : '')} aria-label="Needs attention">
                  <div className="qh" style={{ margin: 0 }}><h2>Needs attention</h2>{openProps.length > 0 && <Link className="linkbtn" href={wfPath(w.id, '?tab=improve')}>Review {openProps.length} suggestion{openProps.length > 1 ? 's' : ''}</Link>}</div>
                  {/* A step with no skill stops every run there, whatever the past runs say: the same thing Lantern leads with. */}
                  {gapStep && <div className="badrow" data-attn="gap"><span className="dot warn" /><div><b>Step {gapAt + 1}: {gapStep.name}</b> <span className="pill warnpill">No skill yet</span><p className="desc" style={{ fontSize: 13, marginTop: 2 }}>A run stops at this step and asks for a skill.</p><Link className="btn sm" style={{ marginTop: 6 }} href={makeSkill.href}>{makeSkill.label}</Link></div></div>}
                  {bad.length > 0 ? bad.slice(0, 3).map((r) => <div className="badrow" key={r.id}><span className={'dot ' + OUT[r.outcome]?.[1]} /><div><b>{r.title}</b> <span className="pill warnpill">{r.cat || OUT[r.outcome]?.[0]}</span><p className="desc" style={{ fontSize: 13, marginTop: 2 }}>{r.why}</p></div></div>) : gapStep ? null : openProps.length ? <p className="desc" style={{ fontSize: 13 }}>No problems in recent runs.</p> : <p className="desc" style={{ fontSize: 13 }}>Nothing right now.</p>}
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
                {w.id === 'nda' && <OnItsOwn on={s.autoRun} offered={onItsOwnOffered(s.day)} readOnlyFor={readOnlyFor} />}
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
