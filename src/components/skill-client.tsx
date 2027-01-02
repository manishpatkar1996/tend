'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { changeSkill, setSkillApproval, undoSkillVersion } from '@/app/actions';
import { Icon } from './icon';
import { tabKeys, useTabInView } from './tab-keys';

type SkillInfo = { id: string; name: string; description: string; clearedFor: string; notFor: string | null; inputs: string | null; outcome: string | null; version: string; approval: boolean; stats: { uses: number; accept: number; pick: number; keepers: number; expert?: number; trend?: string } };
type Version = { n: number; version: string; change: string; source: string; when: string | null; check: string | null; undone: boolean; note: string | null; canUndo: boolean };
type Keeper = { id: number; label: string; note: string; pinned: boolean };
type Pref = { id: number; text: string; source: string; learned: boolean };

// Made-up reasons people changed this skill's findings this week.
const REASONS: [string, number][] = [['Wrong rule', 6], ['Missed something', 4], ['Should have escalated', 2], ['Wrong source', 1]];
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

export function SkillTabs({ skill: s, timeline, keepers, prefs, body }: { skill: SkillInfo; timeline: Version[]; keepers: Keeper[]; prefs: Pref[]; body: string }) {
  const [tab, setTab] = useState('overview');
  const tabRow = useTabInView(tab);
  const [shared, setShared] = useState(false);
  // The button gives way to what it did; focus goes there, not to the top of the page.
  const said = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (shared) said.current?.focus(); }, [shared]);
  const [pending, start] = useTransition();
  const seen = `${s.name} ${s.description} ${s.clearedFor}`;
  return (
    <>
      <div style={{ marginTop: 10 }}>
        {shared
          ? <span ref={said} tabIndex={-1} className="desc" role="status" style={{ fontSize: 13 }}>Link copied. Your colleague lands on this skill with Try it ready.</span>
          : <button className="btn ghost" style={{ paddingLeft: 0 }} onClick={() => { void navigator.clipboard?.writeText(window.location.href).catch(() => {}); setShared(true); }}><Icon name="users" /> Share with a colleague</button>}
      </div>
      <div className="tabs" role="tablist" ref={tabRow} onKeyDown={tabKeys}>
        {[['overview', 'Overview'], ['instructions', 'Instructions'], ['examples', 'Examples']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className={'tab' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'overview' && (
        <div className="dgrid">
          <section className="panel" aria-label="What it learned"><h2>What it learned</h2><p className="sub">Every change, where it came from, and how it was checked</p>
            <div className="tl">
              {timeline.map((t) => (
                <div className={'tli' + (t.undone ? ' undone' : '')} key={t.version}>
                  <span className="ver">{t.version}</span>
                  <div><b>{t.change}</b><small>{t.source}{t.when ? ', ' + t.when : ''}</small>{t.check && <small>{t.check}</small>}{t.note && <small>{t.note}</small>}</div>
                  <span>{t.canUndo && <button className="btn ghost" disabled={pending} onClick={() => start(() => undoSkillVersion(s.id, t.n))}><Icon name="undo" /> Undo</button>}</span>
                </div>
              ))}
            </div>
          </section>
          <div style={{ display: 'grid', gap: 20, alignContent: 'start' }}>
            <section className="panel" aria-label="Health"><h2>Health</h2><p className="sub">This week, sample data</p>
              <div className="stats" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
                <div className="stat"><b>{s.stats.uses}</b><span>Runs</span></div>
                <div className="stat"><b>{s.stats.accept}%</b><span>Accepted, {s.stats.trend}</span></div>
                <div className="stat"><b>{s.stats.pick}%</b><span>Picked for the right work</span></div>
                <div className="stat"><b>{s.id === 'nda' ? '91%' : '\u2014'}</b><span>Findings left unchanged</span></div>
              </div>
              <div style={{ marginTop: 14 }}>
                {REASONS.map(([k, v]) => <div className="frow" style={{ marginBottom: 6 }} key={k}><span>{k}</span><span className="track"><i style={{ width: (v / 6) * 100 + '%' }} /></span><span className="n">{v}</span></div>)}
              </div>
            </section>
            <section className="panel" aria-label="Your preferences for this skill"><h2>Your preferences for this skill</h2><p className="sub">From your workflows. Only you see these</p>
              {prefs.length
                ? prefs.map((m) => <div className="memi" style={{ padding: '10px 0', border: 0 }} key={m.id}><div>{m.text}<small>{m.source}{m.learned ? ', waiting for your OK' : ''}</small></div></div>)
                : <p className="desc">None yet. When you edit its drafts the same way a few times, it learns how you like them.</p>}
            </section>
          </div>
        </div>
      )}

      {tab === 'instructions' && (
        <div className="fm">
          <div className="callout"><b>What the agent sees</b><span>Always loaded when choosing a skill: the name, description and cleared-for line ({words(seen)} words). Loaded only when this skill is chosen: the instructions below (about 1,200 words).</span></div>
          {!s.notFor && <div className="callout warn"><b>Hint</b><span>The description doesn’t say when not to use it. A “not for” line usually stops it being picked for the wrong work.</span></div>}
          <div className="list" style={{ padding: '0 16px' }}>
            {([['name', s.name, 'Always'], ['description', s.description, 'Always'], ['cleared_for', s.clearedFor, 'Always'], ['not_for', s.notFor || 'Not set', 'When chosen'], ['inputs_required', s.inputs, 'When chosen'], ['outcome_metric', s.outcome, 'Dashboard only'], ['version', s.version, '']] as [string, string | null, string][]).map(([k, v, w]) => (
              <div className="fmrow" key={k}><span className="k"><code>{k}</code>{w && <><br /><small>{w}</small></>}</span><span>{v}</span></div>
            ))}
          </div>
          <textarea className="mono" id="skill-body" value={body} readOnly aria-label="SKILL.md" />
          <ChangeWithTend skillId={s.id} keepers={s.stats.keepers} />
          <button className={'switch' + (s.approval ? ' on' : '')} role="switch" aria-checked={s.approval} aria-busy={pending || undefined} onClick={() => { if (!pending) start(() => setSkillApproval(s.id, !s.approval)); }}>
            <i></i> Changes need approval {s.approval ? '(automatic changes are held)' : '(off: changes apply after checks)'}
          </button>
        </div>
      )}

      {tab === 'examples' && (
        <div className="fm">
          <div className="callout"><b>{s.stats.keepers} saved answers{s.stats.expert ? `, including ${s.stats.expert} the team agreed on` : ''}</b><span>Every accepted answer is saved. Before any change applies, the saved answers are re-run and compared. Pinned ones are never dropped.</span></div>
          {keepers.length === 0 && <p className="desc" style={{ marginTop: 4 }}>No saved answers yet. When you accept an answer from this skill, it’s saved here and used to check every future change.</p>}
          {keepers.length > 0 && (
            <div className="list">
              {keepers.map((x) => <div className="lrow" key={x.id}><span className="t">{x.label}<br /><small>{x.note}</small></span>{x.pinned && <span className="pill">Pinned</span>}</div>)}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** Describe a change; Tend writes the rule, replays the keepers, then applies it or holds it. */
function ChangeWithTend({ skillId }: { skillId: string; keepers: number }) {
  const [text, setText] = useState('');
  const [pending, start] = useTransition();
  const [res, setRes] = useState<Awaited<ReturnType<typeof changeSkill>>>(null);
  return (
    <div className="panel" style={{ display: 'grid', gap: 8 }}>
      <b>Change it with Tend</b>
      <p className="desc" style={{ fontSize: 13 }}>Say what should change. Tend writes it as a rule, checks it against the answers people accepted, and applies it only if they still come out right.</p>
      <textarea aria-label="Describe the change" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="For example: delivery charges under $75 count as fine" style={{ font: 'inherit', padding: 10, borderRadius: 10, border: '1px solid var(--line)' }} />
      <div><button className="btn pri" disabled={pending || !text.trim()} onClick={() => start(async () => { setRes(await changeSkill(skillId, text)); setText(''); })}>{pending ? 'Checking against past answers\u2026' : 'Check and apply'}</button></div>
      {res && <p role="status" className="desc" style={{ fontSize: 13.5, color: res.applied ? 'var(--moss)' : 'var(--amber)' }}>{res.applied ? `Applied as v1.${res.version}: ${res.pass} of ${res.total} past answers still right.` : `Not applied: ${res.pass} of ${res.total} past answers still right${res.pinnedFail ? ', and a pinned answer would change' : ''}.`} Rule: {res.rule}</p>}
    </div>
  );
}
