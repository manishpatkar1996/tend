import { PageLoading } from '@/components/page-loading';
import { Fragment, Suspense } from 'react';
import Link from 'next/link';
import { SuggestionItem } from '@/components/improve-client';
import { FlowEditor } from '@/components/flow-editor';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/session';
import { workflowDetail, weekFor, type RunSummary } from '@/lib/queries';
import { coverage } from '@/lib/stats';
import { Icon } from '@/components/icon';
import { SrcTag } from '@/components/src-tag';
import { RecentRuns, PrefsPanel, ShareButton, type RunRow } from '@/components/workflow-detail-client';

const WHO: Record<string, [string, string]> = { tend: ['Tend', 'tend'], skill: ['Skill', 'skill'], you: ['You', 'you'], gap: ['No skill yet', 'gap'] };
const STEP_ICON: Record<string, string> = { tend: 'spark', skill: 'leaf', you: 'users', gap: 'plus' };
const OUT: Record<string, [string, string]> = { good: ['Ran well', 'ok'], fixed: ['Needed a fix', 'warn'], issue: ['Open problem', 'bad'] };
const vs = (n: number) => `v1.${n}`;

async function View({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id } = await params;
  const editing = (await searchParams).edit === '1';
  const s = await getSession();
  const d = await workflowDetail(s.db, id, s.personaId, s.day);
  if (!d) notFound();
  const week = await weekFor(s.db, s.personaId);
  const { w, steps, skills, props } = d;
  const firstSkill = steps.find((x) => x.kind === 'skill')?.skillId ?? null;
  const c = coverage({ ...w, firstSkill }, week);
  const runs: RunRow[] = d.runs.map((r) => {
    const sm = (r.summary ?? {}) as RunSummary;
    return { id: r.id, title: r.title, when: r.whenLabel ?? '', auto: r.auto, outcome: r.outcome ?? 'good', result: sm.result ?? '', inputs: sm.inputs ?? null, steps: sm.steps ?? [], dur: sm.dur ?? '', why: sm.why ?? '', cat: sm.cat ?? null, chatId: null };
  });
  const counts = { good: 0, fixed: 0, issue: 0 } as Record<string, number>;
  runs.forEach((r) => { counts[r.outcome] = (counts[r.outcome] ?? 0) + 1; });
  const bad = runs.filter((r) => r.outcome !== 'good');
  const openProps = props.filter((p) => p.status === 'open');
  const tsReq = props.some((p) => p.id === 'w-ts' && p.status === 'accepted');
  const nda = skills.nda;
  const rules = w.rules.concat(w.id === 'nda' && nda && nda.liveVersion >= 5 ? ['Changed settlement instructions go to Treasury to verify (from v1.5)'] : []);
  const coupa = !!s.access.coupa;

  return (
    <div className="scrollarea"><div className="wrap wide">
      <Link className="btn ghost" style={{ paddingLeft: 0 }} href="/workflows">All workflows</Link>
      <div className="wfdhead">
        <span className="wfic"><Icon name="flow" /></span>
        <div style={{ flex: 1, minWidth: 0 }}><h1>{w.name}{w.isNew && <> <span className="pill">New this month</span></>}</h1><p className="sub" style={{ margin: '2px 0 0' }}>{w.description}</p></div>
        <ShareButton />
        <Link className="btn pri" href={`/chat?workflow=${w.id}`}><Icon name="send" /> Run workflow</Link>
      </div>

      <div className="hband">
        {runs.length ? (
          <>
            <div className="hbstrip" aria-label="Recent runs, oldest to newest">{runs.slice().reverse().map((r) => <i key={r.id} className={OUT[r.outcome]?.[1]} title={`${r.title}: ${OUT[r.outcome]?.[0]}`} />)}</div>
            <div className="hbstat"><b>{counts.good}</b><span>ran well</span></div>
            <div className="hbstat"><b>{counts.fixed}</b><span>needed a fix</span></div>
            <div className={'hbstat' + (counts.issue ? ' badtxt' : '')}><b>{counts.issue}</b><span>open problem{counts.issue === 1 ? '' : 's'}</span></div>
          </>
        ) : <span className="desc">No runs yet.</span>}
        <div className="hbstat"><b>{c[0]} of {c[1]}</b><span>{w.perWeek ? 'this week' : 'this month'} with Tend</span></div>
        <div className="hbstat"><b>{w.timeWith ?? '\u2014'}</b><span>typical, was {w.timeBefore ?? '\u2014'}</span></div>
      </div>

      <div className="wfdgrid">
        <div className="wfdmain">
          <section className="panel flowpanel" aria-label="How it works">
            <div className="qh" style={{ margin: 0 }}><h2>How it works</h2>{!editing && <Link className="btn ghost sm" href={`/workflows/${w.id}?edit=1`}>Edit steps</Link>}</div>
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
                        <b className="fname">{st.name}</b>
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
                          {sk && <Link className="skillchip" href={`/skills/${sk.id}`}><Icon name="leaf" /> {sk.name} {vs(sk.liveVersion)}</Link>}
                          {(k === 'gap' || (k === 'skill' && !sk)) && <Link className="btn sm" href={`/skills/new${w.id === 'lic' ? '?fork=nda' : ''}`}>{w.id === 'lic' ? 'Fork a skill for this step' : 'Create a skill for this step'}</Link>}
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
          <section className={'panel' + (bad.some((r) => r.outcome === 'issue') || openProps.length ? ' attn' : '')} aria-label="Needs attention">
            <div className="qh" style={{ margin: 0 }}><h2>Needs attention</h2>{openProps.length > 0 && <span className="desc">{openProps.length} suggestion{openProps.length > 1 ? 's' : ''}</span>}</div>
            {bad.length > 0 && (
              <>
                <h3 className="h3">What didn’t go well</h3>
                {bad.map((r) => <div className="badrow" key={r.id}><span className={'dot ' + OUT[r.outcome]?.[1]} /><div><b>{r.title}</b> <span className="pill warnpill">{r.cat || OUT[r.outcome]?.[0]}</span><p className="desc" style={{ fontSize: 13, marginTop: 2 }}>{r.why}</p></div></div>)}
              </>
            )}
            <h3 className="h3">Improve this workflow</h3>
            {props.length === 0 && <p className="desc" style={{ fontSize: 13 }}>No suggestions right now. Tonight’s run will look again.</p>}
            {props.map((x) => <SuggestionItem key={x.id} x={{ id: x.id, kind: x.kind, title: x.title, detail: x.detail, tag: x.tag, status: x.status, result: x.result ?? (x.status === 'accepted' ? 'Done. The workflow is updated.' : x.status === 'rejected' ? 'Not applied.' : null), apply: x.apply }} />)}
          </section>

          <RecentRuns runs={runs} />

          <PrefsPanel workflowId={w.id} own={d.prefs.map((p) => ({ id: p.id, text: p.text, source: p.source, when: p.whenLabel }))} skillPrefs={d.facts.map((f) => ({ id: f.id, text: f.text, source: f.source, skill: skills[f.skillId!]?.name ?? f.skillId!, learned: f.status === 'learned', conflict: f.conflict }))} />

          {rules.length > 0 && (
            <section className="panel" aria-label="Rules"><h2>Rules</h2><p className="sub">Limits every run follows</p>
              {rules.map((r) => <div className="rulerow" key={r}><Icon name="shield" /> <span>{r}</span></div>)}
            </section>
          )}
        </div>
      </div>
    </div></div>
  );
}

export default function Page(props: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  return <Suspense fallback={<PageLoading />}><View params={props.params} searchParams={props.searchParams} /></Suspense>;
}
