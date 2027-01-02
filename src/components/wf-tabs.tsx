'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useSearchParams } from 'next/navigation';
import { addInputRule, setInputRule, setPrepareAhead, setOnItsOwn } from '@/app/actions';
import { tabKeys, useTabInView } from './tab-keys';
import { ON_ITS_OWN_BAR, ON_ITS_OWN_NOT_YET } from '@/lib/autonomy';

/** The right pane of a workflow page: tabs that change while the flow on the left stays put.
 *  The tab lives in `?tab=`, so links from Lantern and Needs attention to another tab on the same page
 *  switch it, and a tab picked by hand stays on reload. On a phone this pane sits below the steps,
 *  so a link that names a tab also brings the tabs into view. */
export function WfTabs({ tabs }: { tabs: { key: string; label: string; node: React.ReactNode }[] }) {
  const pick = (k?: string | null) => (k && tabs.some((t) => t.key === k) ? k : tabs[0].key);
  const urlTab = useSearchParams().get('tab');
  const [tab, setTab] = useState(pick(urlTab));
  const tabRow = useTabInView(tab);
  const [seen, setSeen] = useState(urlTab);
  if (urlTab !== seen) { setSeen(urlTab); setTab(pick(urlTab)); }
  const ref = useRef<HTMLDivElement>(null);
  const byHand = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (byHand.current) { byHand.current = false; return; }
    if (!el || pick(urlTab) === tabs[0].key) return;
    const r = el.getBoundingClientRect();
    if (r.top > window.innerHeight * 0.6 || r.bottom < 0) {
      el.scrollIntoView({ block: 'start' });
    }
    // Only when the tab in the address changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);
  const choose = (k: string) => {
    if (k === tab) return;
    setTab(k);
    byHand.current = true;
    const u = new URL(window.location.href);
    if (k === tabs[0].key) u.searchParams.delete('tab'); else u.searchParams.set('tab', k);
    window.history.replaceState(null, '', u);
  };
  return (
    <div className="wftabs" ref={ref}>
      <div className="tabs" role="tablist" ref={tabRow} onKeyDown={tabKeys} aria-label="Workflow">
        {tabs.map((t) => <button key={t.key} role="tab" aria-selected={tab === t.key} tabIndex={tab === t.key ? 0 : -1} className={'tab' + (tab === t.key ? ' on' : '')} onClick={() => choose(t.key)}>{t.label}</button>)}
      </div>
      {tabs.map((t) => <div key={t.key} role="tabpanel" hidden={tab !== t.key}>{t.node}</div>)}
    </div>
  );
}

/** A setting someone who doesn't own the workflow can read but not change (the server ignores them: `ownWorkflow`). */
/** On its own (Daily cash breaks): the last stop on the autonomy path, offered once it has earned it and taken back in one click. */
export function OnItsOwn({ on, offered, readOnlyFor = null }: { on: boolean; offered: boolean; readOnlyFor?: string | null }) {
  const [pending, start] = useTransition();
  const why = on ? 'New statements are matched as they arrive and wait for you on Home. You still clear every break. Turn it off to review every run again.'
    : offered ? `It has earned it: ${ON_ITS_OWN_BAR}. New statements would be matched as they arrive; you still clear every break.`
    : ON_ITS_OWN_NOT_YET;
  return (
    <section className="panel" aria-label="On its own">
      <div className="lrow" style={{ border: 0, padding: 0 }}>
        <span className="t"><b>On its own</b><br /><small id="onitsown-why">{why} It never sends, approves or pays.</small></span>
        {readOnlyFor ? <ReadOnlyState on={on} /> : <button className={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label="On its own" aria-describedby="onitsown-why" aria-busy={pending || undefined} disabled={!on && !offered} onClick={() => { if (!pending) start(() => setOnItsOwn(!on)); }}><i></i> {on ? 'On' : 'Off'}</button>}
      </div>
    </section>
  );
}

function ReadOnlyState({ on }: { on: boolean }) {
  return <span className={'pill' + (on ? ' on' : '')}>{on ? 'On' : 'Off'}</span>;
}

/** Input rules: plain-English checks before the skill runs, each switchable, plus Add a rule.
 *  `readOnlyFor` names the owner when the viewer isn't them: the rules show, the controls don't (the page says who can). */
export function InputRules({ workflowId, rules, suggested, readOnlyFor = null }: { workflowId: string; rules: { text: string; on: boolean; source: string }[]; suggested: string | null; readOnlyFor?: string | null }) {
  const [text, setText] = useState('');
  const [pending, start] = useTransition();
  return (
    <section className="panel" aria-label="Input rules">
      <h2>Rules on the inputs</h2>
      <p className="sub">Tend checks these before the skill runs. If one fails, the run stops and says why.</p>
      {rules.length === 0 && <p className="desc">No rules yet.</p>}
      {rules.map((r, i) => (
        <div className="lrow" key={i} data-rule={i}>
          <span className="t">{r.text}<br /><small>{r.source}</small></span>
          {readOnlyFor ? <ReadOnlyState on={r.on} /> : <button className={'switch' + (r.on ? ' on' : '')} role="switch" aria-checked={r.on} aria-label={r.text} aria-busy={pending || undefined} onClick={() => { if (!pending) start(() => setInputRule(workflowId, i, !r.on)); }}><i></i> {r.on ? 'On' : 'Off'}</button>}
        </div>
      ))}
      {!readOnlyFor && (
        <>
          {suggested && <div className="callout" style={{ marginTop: 10 }}><b>Suggested from your runs</b><span>{suggested}</span><div style={{ marginTop: 8 }}><button className="btn sm" disabled={pending} onClick={() => start(() => addInputRule(workflowId, suggested.split(': ')[0]))}>Add this rule</button></div></div>}
          <div className="asrow" style={{ marginTop: 10 }}>
            <input className="search" style={{ flex: 1 }} placeholder="e.g. Statements in by 07:30" aria-label="Add a rule" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn" disabled={pending || !text.trim()} onClick={() => start(async () => { await addInputRule(workflowId, text); setText(''); })}>Add</button>
          </div>
        </>
      )}
    </section>
  );
}

export function PrepareAhead({ workflowId, on, readOnlyFor = null }: { workflowId: string; on: boolean; readOnlyFor?: string | null }) {
  const [pending, start] = useTransition();
  return (
    <section className="panel" aria-label="Prepare ahead">
      <div className="lrow" style={{ border: 0, padding: 0 }}>
        <span className="t"><b>Prepare ahead</b><br /><small>Tend runs this workflow as soon as the work appears, up to your review. It never sends, approves or pays.</small></span>
        {readOnlyFor ? <ReadOnlyState on={on} /> : <button className={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label="Prepare ahead" aria-busy={pending || undefined} onClick={() => { if (!pending) start(() => setPrepareAhead(workflowId, !on)); }}><i></i> {on ? 'On' : 'Off'}</button>}
      </div>
    </section>
  );
}
