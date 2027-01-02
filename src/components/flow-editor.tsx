'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createWorkflow, saveWorkflowSteps, draftWorkflowFromSop } from '@/app/actions';
import { SAMPLE_SOP } from '@/lib/skills/sop-sample';
import { Icon } from './icon';
import { useKeepFocus } from './keep-focus';
import { wfPath } from '@/lib/slugs';

export type EditStep = { name: string; kind: string; skillId: string | null; description: string; whenText: string; produces: string; gate: boolean };
const WHO: Record<string, string> = { tend: 'Tend', skill: 'Skill', you: 'You', gap: 'No skill yet' };
const ICON: Record<string, string> = { tend: 'spark', skill: 'leaf', you: 'users', gap: 'plus' };

/** Add, edit, move and remove a workflow's steps, then save them all at once. */
export function FlowEditor({ workflowId, initial, skills, onChange }: { workflowId?: string; initial: EditStep[]; skills: { id: string; name: string }[]; onChange?: (s: EditStep[]) => void }) {
  const [steps, setStepsState] = useState(initial);
  const setSteps = (s: EditStep[]) => { setStepsState(s); onChange?.(s); };
  const [form, setFormState] = useState<{ mode: 'add'; at: number } | { mode: 'edit'; i: number } | null>(null);
  // When the step form closes, a keyboard user goes back to the step's Edit button, or to the Add button they pressed.
  const focusTo = useRef<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (form || !focusTo.current) return;
    box.current?.querySelector<HTMLElement>(focusTo.current)?.focus();
    focusTo.current = null;
  }, [form]);
  const closeForm = (to: string) => { focusTo.current = to; setFormState(null); };
  const setForm = setFormState;
  const known = new Set(skills.map((s) => s.id));
  const [pending, start] = useTransition();
  const router = useRouter();
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= steps.length) return; const ns = steps.slice(); [ns[i], ns[j]] = [ns[j], ns[i]]; setSteps(ns); };
  const save = (st: EditStep) => {
    const ns = steps.slice();
    const i = form?.mode === 'edit' ? form.i : form?.mode === 'add' ? form.at : 0;
    if (form?.mode === 'edit') ns[form.i] = st; else if (form?.mode === 'add') ns.splice(form.at, 0, st);
    setSteps(ns); closeForm(`[data-step="${i + 1}"] [data-edit]`);
  };
  const ins = (at: number) => (
    <div className="fins">{form?.mode === 'add' && form.at === at
      ? <StepForm skills={skills} onSave={save} onCancel={() => closeForm(`[data-add="${at}"]`)} />
      : <button className="finsbtn" data-add={at} aria-label="Add a step here" onClick={() => setForm({ mode: 'add', at })}><Icon name="plus" /> Add a step here</button>}</div>
  );
  return (
    <div ref={box}>
      <div className="flow">
        {ins(0)}
        {steps.map((st, i) => {
          // A step naming a skill that doesn't exist yet (the corporate action step before the fork) has no skill: say so, never its id.
          const k = !(st.kind in WHO) || (st.kind === 'skill' && !(st.skillId && known.has(st.skillId))) ? 'gap' : st.kind;
          return (
            <div key={i}>
              <div className={'fstep ' + k} data-step={i + 1}>
                <span className={'fnode ' + k}><Icon name={ICON[k]} /></span>
                <div className="fbody">
                  {form?.mode === 'edit' && form.i === i ? <StepForm init={st} skills={skills} onSave={save} onCancel={() => closeForm(`[data-step="${i + 1}"] [data-edit]`)} /> : <>
                    <div className="ftop"><span className="fnum">Step {i + 1}</span><span className={'who ' + k}>{WHO[k]}</span>{st.whenText && <span className="fwhen">{st.whenText}</span>}
                      <span className="fedit">
                        <button className="iconbtn sm" aria-label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>{'\u2191'}</button>
                        <button className="iconbtn sm" aria-label={`Move step ${i + 1} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}>{'\u2193'}</button>
                        <button className="btn ghost sm" data-edit aria-label={`Edit step ${i + 1}`} onClick={() => setForm({ mode: 'edit', i })}>Edit</button>
                        <button className="iconbtn sm" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}><Icon name="x" /></button>
                      </span></div>
                    <b className="fname">{st.name}</b>
                    {st.description && <span className="desc">{st.description}</span>}
                    <div className="fmeta">{k === 'skill' && st.skillId && <span className="skillchip"><Icon name="leaf" /> {skills.find((s) => s.id === st.skillId)?.name}</span>}{st.produces && <span className="fout">Produces: {st.produces}</span>}</div>
                  </>}
                </div>
              </div>
              {st.gate && st.kind !== 'you' && <div className="fgate"><span>Waits for your OK</span></div>}
              {ins(i + 1)}
            </div>
          );
        })}
      </div>
      {workflowId && <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <button className="btn pri" disabled={pending || !!form} onClick={() => start(async () => { await saveWorkflowSteps(workflowId, steps); router.push(wfPath(workflowId)); })}>{pending ? 'Saving\u2026' : 'Save steps'}</button>
        <Link className="btn ghost" href={wfPath(workflowId)}>Cancel</Link>
      </div>}
    </div>
  );
}

export function StepForm({ init, skills, onSave, onCancel }: { init?: EditStep; skills: { id: string; name: string }[]; onSave: (s: EditStep) => void; onCancel: () => void }) {
  const [name, setName] = useState(init?.name ?? '');
  const [desc, setDesc] = useState(init?.description ?? '');
  const [who, setWho] = useState(init ? (init.kind === 'gap' ? 'skill' : init.kind) : 'you');
  // "No skill yet" keeps a step without a skill, so editing its words never hands it someone else's skill. A step that names a
  // skill not made yet keeps that name (the fork fills it in later); any other step without one gets ''.
  const missing = init?.kind === 'skill' && init.skillId && !skills.some((s) => s.id === init.skillId) ? init.skillId : '';
  const [sid, setSid] = useState(init?.kind === 'skill' && init.skillId ? init.skillId : missing);
  const [when, setWhen] = useState(init?.whenText ?? '');
  const [out, setOut] = useState(init?.produces ?? '');
  const [gate, setGate] = useState(init ? init.gate : true);
  return (
    <div className="stepform">
      <b>{init ? 'Edit step' : 'Add a step'}</b>
      <label>Step name<input className="search" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Check the letter is signed" /></label>
      <label>What happens in this step<textarea className="search" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Compare the new instructions with the ones on our list." /></label>
      <div className="sfwho" role="radiogroup" aria-label="Who does it">
        {([['you', 'users', 'You', 'You do it by hand'], ['skill', 'leaf', 'Tend, with a skill', 'A skill does it the same way every time'], ['tend', 'spark', 'Tend, automatically', 'Looks something up, routes or files it']] as const).map(([k, ic, t, d]) => (
          <button key={k} role="radio" aria-checked={who === k} className={'sfopt' + (who === k ? ' on' : '')} onClick={() => setWho(k)}><span className={'fnode sm ' + k}><Icon name={ic} /></span><span><b>{t}</b><small>{d}</small></span></button>
        ))}
      </div>
      {who === 'skill' && <div className="asrow"><label>Which skill<select className="search" value={sid} onChange={(e) => setSid(e.target.value)}><option value={missing}>No skill yet: create one later</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><Link className="btn ghost" href="/skills/new"><Icon name="plus" /> Create a new skill</Link></div>}
      <div className="asrow">
        <label style={{ flex: '1 1 200px' }}>Only when (optional)<input className="search" value={when} onChange={(e) => setWhen(e.target.value)} placeholder="e.g. Only when the amount is over $50,000" /></label>
        <label style={{ flex: '1 1 200px' }}>What it produces (optional)<input className="search" value={out} onChange={(e) => setOut(e.target.value)} placeholder="e.g. A list of missing documents" /></label>
      </div>
      {who !== 'you' && <label className="sfcheck"><input type="checkbox" checked={gate} onChange={() => setGate(!gate)} /> Wait for my OK before the next step</label>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn pri" disabled={!name.trim()} onClick={() => onSave({ name: name.trim(), kind: who === 'skill' && !sid ? 'gap' : who, skillId: who === 'skill' && sid ? sid : null, description: desc.trim(), whenText: when.trim(), produces: out.trim(), gate: who === 'you' ? true : gate })}>{init ? 'Save step' : 'Add step'}</button>
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

const SOURCES: [string, string][] = [['outlook', 'Outlook'], ['teams', 'Teams'], ['servicenow', 'ServiceNow'], ['coupa', 'Fund ledger'], ['cal', 'Calendar']];
type Input = { name: string; format: string; from: string; required: string };
export type Draft = { suggestionId: string | null; name: string; description: string; steps: EditStep[]; sources: string[]; inputs: Input[] };

/** Describe the work, let Tend draft the steps, adjust them, then create the workflow. */
// Past examples Tend saw for spotted work: what Tend's draft would do, next to what the person actually did.
const EXAMPLES: Record<string, { what: string; tend: string; you: string; match: boolean }[]> = {
  'sw-vsetup': [
    { what: 'Halden Prime, 2 Dec: new USD account at First Harbor Bank', tend: 'Signed, on letterhead, differs from our list: send to Treasury to verify', you: 'Sent to Treasury', match: true },
    { what: 'Northbridge, 18 Nov: new EUR account', tend: 'Not signed: ask Northbridge for a signed copy before anything else', you: 'Asked for a signed copy', match: true },
    { what: 'Corvid Bank, 9 Nov: new intermediary bank', tend: 'Send to Treasury to verify', you: 'Sent to Treasury and told Rachel, because it covered more than $1M a day', match: false },
  ],
};
const GENERIC = [
  { what: 'The last time this came in', tend: 'Follows the drafted steps', you: 'Did the same steps by hand', match: true },
  { what: 'The time before', tend: 'Follows the drafted steps', you: 'Did the same steps by hand', match: true },
];

/** Try the draft on past examples before turning it on. Approved ones become its first saved answers. */
function TryOnPast({ examples, onDone }: { examples: { what: string; tend: string; you: string; match: boolean }[]; onDone: (approved: number) => void }) {
  const [ran, setRan] = useState(false);
  const [marks, setMarks] = useState<Record<number, 'ok' | 'fix' | 'bad'>>({});
  const all = ran && Object.keys(marks).length === examples.length;
  const approved = Object.values(marks).filter((m) => m !== 'bad').length;
  useEffect(() => { if (all) onDone(approved); }, [all, approved, onDone]);
  // The Try button gives way to the examples: focus goes to the first one's button, not to the top of the page.
  const trial = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ran) trial.current?.querySelector('button')?.focus(); }, [ran]);
  return (
    <section className="panel" style={{ marginTop: 16 }} aria-label="Try it on past examples">
      <h2>Try it on past examples</h2>
      <p className="sub">Tend runs the draft on work you already did and puts its answer next to yours. Nothing runs on new work until you turn it on.</p>
      {!ran ? <button className="btn" onClick={() => setRan(true)}><Icon name="spark" /> Try it on {examples.length} past examples</button> : (
        <div className="trial" ref={trial}>
          <div className="trow head"><span>Example</span><span>What Tend would do</span><span>What you did</span><span /></div>
          {examples.map((x, i) => (
            <div className={'trow' + (x.match ? '' : ' differs')} key={i} data-example={i}>
              <span><b>{x.what}</b></span><span>{x.tend}</span><span>{x.you}{!x.match && <small>Different: your procedure doesn&rsquo;t say when Rachel is told</small>}</span>
              <span className="tacts">{marks[i] ? <span className="pill">{marks[i] === 'ok' ? 'Approved' : marks[i] === 'fix' ? 'Fixed' : 'Not a good example'}</span> : <>
                <button className="btn sm" onClick={() => setMarks({ ...marks, [i]: x.match ? 'ok' : 'fix' })}>{x.match ? 'Approve' : 'Fix it'}</button>
                <button className="btn ghost sm" onClick={() => setMarks({ ...marks, [i]: 'bad' })}>Not a good example</button></>}</span>
            </div>
          ))}
          {all && <p className="desc" style={{ marginTop: 8 }}>{Object.values(marks).filter((m) => m !== 'bad').length} become this workflow&rsquo;s first saved answers. Every later change is re-tested on them.</p>}
        </div>
      )}
    </section>
  );
}

export function NewWorkflowForm({ draft, skills, suggestions }: { draft: Draft; skills: { id: string; name: string }[]; suggestions: { name: string; keywords: string; steps: EditStep[]; inputs: Input[]; sources: string[] }[] }) {
  const [name, setName] = useState(draft.name);
  const [desc, setDesc] = useState(draft.description);
  const [steps, setSteps] = useState<EditStep[]>(draft.steps);
  const [sources, setSources] = useState<string[]>(draft.sources.length ? draft.sources : ['outlook']);
  const [inputs, setInputs] = useState<Input[]>(draft.inputs);
  const [inName, setInName] = useState('');
  const [inFmt, setInFmt] = useState('PDF');
  const [pending, start] = useTransition();
  const [sop, setSop] = useState('');
  const [questions, setQuestions] = useState<string[]>([]);
  const [tried, setTried] = useState<number | null>(null);
  const fromSop = (text: string) => start(async () => {
    const d = await draftWorkflowFromSop(text);
    setName(d.name); setDesc(d.description); setQuestions(d.questions);
    setSteps(d.steps.map((x) => ({ name: x.name, kind: x.kind, skillId: null, description: x.description, whenText: '', produces: '', gate: x.kind === 'you' })));
    setInputs(d.inputs.map((n) => ({ name: n, format: 'PDF', from: 'The email', required: 'Required' })));
  });
  const draftSteps = () => {
    const text = `${name} ${desc}`.toLowerCase();
    const hit = suggestions.find((s) => s.keywords.split(' ').some((k) => k && text.includes(k)));
    if (hit) { setSteps(hit.steps); if (!inputs.length) setInputs(hit.inputs); return; }
    setSteps([
      { name: 'Gather the inputs', kind: 'tend', skillId: null, description: 'Collects what the steps need', whenText: '', produces: '', gate: false },
      { name: desc.trim().replace(/\.$/, '') || name.trim() || 'Do the work', kind: 'gap', skillId: null, description: 'No skill yet', whenText: '', produces: '', gate: false },
      { name: 'Review and finish', kind: 'you', skillId: null, description: 'You check the result', whenText: '', produces: '', gate: true },
    ]);
  };
  // Draft the steps and the procedure's buttons give way to the drafted steps: focus goes to their heading, not to the
  // top of the page. Approve, Fix it and the rest keep a keyboard user in the examples (useKeepFocus).
  const keep = useKeepFocus<HTMLDivElement>();
  const stepsHead = useRef<HTMLHeadingElement>(null);
  const hadSteps = useRef(steps.length > 0);
  useEffect(() => {
    if (steps.length && !hadSteps.current) stepsHead.current?.focus();
    hadSteps.current = steps.length > 0;
  }, [steps.length]);
  return (
    <div ref={keep}>
      <section className="panel" style={{ marginTop: 18 }}><h2>The work</h2>
        <div className="formgrid">
          <label>Name<input className="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Settlement instruction changes" /></label>
          <label>What it is, in a sentence<textarea className="search" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. I check new broker instructions against our list, then tell Treasury" /></label>
        </div>
        {!steps.length && <button className="btn pri" style={{ marginTop: 12 }} disabled={!name.trim() && !desc.trim()} onClick={draftSteps}><Icon name="spark" /> Draft the steps</button>}
      </section>
      {!steps.length && (
        <section className="panel" style={{ marginTop: 16 }} aria-label="From your procedure">
          <h2>Or start from your team&rsquo;s procedure</h2>
          <p className="sub">Paste the SOP. Tend breaks it into what starts it, what it needs and the steps, with your check at the end, and asks about anything the SOP leaves vague.</p>
          <textarea className="search" rows={6} aria-label="Procedure text" value={sop} onChange={(e) => setSop(e.target.value)} placeholder="Paste the procedure here" />
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button className="btn pri" disabled={pending || !sop.trim()} onClick={() => fromSop(sop)}><Icon name="spark" /> {pending ? 'Drafting\u2026' : 'Draft from the procedure'}</button>
            <button className="btn" disabled={pending} onClick={() => { setSop(SAMPLE_SOP); fromSop(SAMPLE_SOP); }}>Use the sample SSI procedure</button>
          </div>
        </section>
      )}
      {questions.length > 0 && <div className="callout" style={{ marginTop: 16 }}><b>Questions about your procedure</b>{questions.map((q) => <span key={q}>{q}</span>)}</div>}
      {steps.length > 0 && <>
        <section className="panel flowpanel" style={{ marginTop: 16 }}><h2 ref={stepsHead} tabIndex={-1}>How it works</h2><p className="sub">Tend drafted these steps. Add a step anywhere, edit what each one does, or reorder them.</p>
          <FlowEditor initial={steps} skills={skills} onChange={setSteps} /></section>
        <section className="panel" style={{ marginTop: 16 }}><h2>Inputs it needs</h2><p className="sub">Checked before every run</p>
          <table className="wfdtab"><tbody>{inputs.map((x, i) => <tr key={i}><td><b>{x.name}</b></td><td className="desc">{x.format}</td><td className="desc">{x.from}</td><td><button className={'req' + (x.required === 'Required' ? ' on' : '')} onClick={() => setInputs(inputs.map((y, j) => (j === i ? { ...y, required: y.required === 'Required' ? 'Optional' : 'Required' } : y)))}>{x.required}</button></td><td><button className="iconbtn sm" aria-label={`Remove ${x.name}`} onClick={() => setInputs(inputs.filter((_, j) => j !== i))}><Icon name="x" /></button></td></tr>)}</tbody></table>
          <div className="asrow" style={{ marginTop: 10 }}><input className="search" placeholder="Add an input, e.g. Broker letter" value={inName} onChange={(e) => setInName(e.target.value)} /><select className="search" value={inFmt} onChange={(e) => setInFmt(e.target.value)}>{['PDF', 'Excel', 'Email', 'Coupa record'].map((f) => <option key={f}>{f}</option>)}</select><button className="btn" disabled={!inName.trim()} onClick={() => { setInputs([...inputs, { name: inName.trim(), format: inFmt, from: 'The email', required: 'Required' }]); setInName(''); }}>Add input</button></div>
        </section>
        <section className="panel" style={{ marginTop: 16 }}><h2>Where the work comes from</h2><div className="chips" style={{ marginTop: 8 }}>{SOURCES.map(([k, l]) => <label key={k} className={'chip' + (sources.includes(k) ? ' on' : '')}><input type="checkbox" checked={sources.includes(k)} onChange={() => setSources(sources.includes(k) ? sources.filter((x) => x !== k) : [...sources, k])} /> {l}</label>)}</div></section>
        <TryOnPast examples={EXAMPLES[draft.suggestionId ?? ''] ?? GENERIC} onDone={setTried} />
        <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
          <button className="btn pri" disabled={!name.trim() || pending} onClick={() => start(async () => { await createWorkflow({ suggestionId: draft.suggestionId, name: name.trim(), description: desc.trim(), steps, sources, inputs }); })}>{pending ? 'Creating\u2026' : tried != null ? 'Turn it on' : 'Create workflow'}</button>
          <Link className="btn ghost" href="/workflows">Cancel</Link>
        </div>
      </>}
    </div>
  );
}
