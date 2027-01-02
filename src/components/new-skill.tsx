'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { createSkillFromDescription, createSkillFromFile, forkCreditNoteSkill } from '@/app/actions';

/** Three ways to start a skill: fork one that works, describe a new one, or paste a SKILL.md. */
export function NewSkillOptions({ forked }: { forked: boolean }) {
  const [mode, setMode] = useState<null | 'describe' | 'upload'>(null);
  const [name, setName] = useState('');
  const [what, setWhat] = useState('');
  const [body, setBody] = useState('');
  const [pending, start] = useTransition();
  // Describe and Paste give way to their form; focus goes to its first box, not to the top of the page.
  const first = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  useEffect(() => { if (mode) first.current?.focus(); }, [mode]);
  return (
    <div className="list" style={{ marginTop: 22 }}>
      {!forked && <div className="lrow"><span className="t"><b>Fork Match and explain cash breaks into Match corporate action breaks</b><br /><small>Recommended. People in Operations asked about corporate action breaks 6 times this week. Keeps the cash checks that apply and adds the event, the position before and after, and cash in lieu</small></span><button className="btn pri" disabled={pending} onClick={() => start(() => forkCreditNoteSkill())}>Fork it</button></div>}
      <div className="lrow" style={{ display: 'block' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}><span className="t"><b>Describe a new skill</b><br /><small>Say what it should do; Tend drafts the SKILL.md. It starts as not yet checked.</small></span>{mode !== 'describe' && <button className="btn" onClick={() => setMode('describe')}>Describe</button>}</div>
        {mode === 'describe' && <div className="stepform" style={{ marginTop: 10 }}>
          <label>Name<input ref={(el) => { if (mode === 'describe') first.current = el; }} className="search" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Check new settlement instructions" /></label>
          <label>What it should do<textarea className="search" rows={3} value={what} onChange={(e) => setWhat(e.target.value)} placeholder="e.g. Check a broker's new settlement instructions are on letterhead, signed, and match the account name we hold" /></label>
          <div><button className="btn pri" disabled={pending || !name.trim() || !what.trim()} onClick={() => start(() => createSkillFromDescription(name, what))}>{pending ? 'Drafting\u2026' : 'Draft the skill'}</button></div>
        </div>}
      </div>
      <div className="lrow" style={{ display: 'block' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}><span className="t"><b>Add a SKILL.md</b><br /><small>Paste one written for Claude; Tend reads its front matter</small></span>{mode !== 'upload' && <button className="btn" onClick={() => setMode('upload')}>Paste</button>}</div>
        {mode === 'upload' && <div className="stepform" style={{ marginTop: 10 }}>
          <label>SKILL.md<textarea ref={(el) => { if (mode === 'upload') first.current = el; }} className="search mono" rows={8} value={body} onChange={(e) => setBody(e.target.value)} placeholder={'---\nname: check-new-ssi\ndescription: ...\n---\n# Check new settlement instructions\n...'} /></label>
          <div><button className="btn pri" disabled={pending || !/^---[\s\S]*name:/.test(body.trim())} onClick={() => start(() => createSkillFromFile(body))}>{pending ? 'Adding\u2026' : 'Add the skill'}</button></div>
        </div>}
      </div>
    </div>
  );
}
