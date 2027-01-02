'use client';
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { Icon } from './icon';
import { uploadDocument } from '@/app/actions';

export type ComposerData = {
  workflows: { id: string; name: string; steps: string[]; gap?: boolean }[];
  skills: { id: string; name: string; description: string }[];
  documents: { id: string; fileName: string; vendorKind: string | null; kind: string; uploaded?: boolean }[];
};
export type ComposerInput = { text?: string; documentId?: string | null; skillId?: string | null; workflowId?: string | null };

/**
 * The message box: type, attach a document with +, or pick a workflow or skill with @ (workflows first).
 * `busy` is true while Tend is still writing an answer in this chat: the box stays open for typing, but nothing is sent
 * until the answer is done, so a second question can't land above the answer to the first.
 */
export function Composer({ data, onSend, placeholder, down, initial, busy = false }: { data: ComposerData; onSend: (i: ComposerInput) => Promise<unknown>; placeholder?: string; down?: boolean; initial?: ComposerInput; busy?: boolean }) {
  const [t, setT] = useState('');
  const [file, setFile] = useState<string | null>(null);
  const [skillId, setSkill] = useState<string | null>(initial?.skillId ?? null);
  const [wfId, setWf] = useState<string | null>(initial?.workflowId ?? null);
  const [menu, setMenu] = useState<null | 'plus' | 'skills' | 'wfs'>(null);
  const [pending, start] = useTransition();
  const [uploads, setUploads] = useState<ComposerData['documents']>([]);
  const [upMsg, setUpMsg] = useState<string | null>(null);
  const [heldNote, setHeldNote] = useState(false);
  const [uploading, startUpload] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  // The box grows with what she types (and with its placeholder while empty) up to the CSS max-height, then scrolls.
  // With a fixed one-line box, a message longer than a line showed only its last line, most of all on a phone.
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [t, placeholder]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setMenu(null); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu]);

  const at = /(^|\s)@(\w*)$/.exec(t);
  const ql = at ? at[2].toLowerCase() : '';
  const atW = at ? data.workflows.filter((w) => w.name.toLowerCase().includes(ql)) : [];
  const atS = at ? data.skills.filter((s) => s.name.toLowerCase().includes(ql)) : [];
  const showAt = !!at && (atW.length > 0 || atS.length > 0);
  const clearAt = () => { if (at) setT(t.slice(0, at.index + (at[1] ? 1 : 0))); };
  const focus = () => setTimeout(() => input.current?.focus(), 0);
  const pickSkill = (id: string) => { setSkill(id); setWf(null); clearAt(); setMenu(null); focus(); };
  const pickWf = (id: string) => { setWf(id); setSkill(null); clearAt(); setMenu(null); focus(); };
  const ready = !!(t.trim() || file || skillId || wfId) && !pending && !uploading && !busy;
  // Once the answer is done, the note about waiting for it goes away (adjusted while rendering, not in an effect).
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) { setWasBusy(busy); if (!busy) setHeldNote(false); }
  const go = () => {
    if (busy && (t.trim() || file || skillId || wfId)) { setHeldNote(true); return; }
    if (!ready) return;
    const payload = { text: t.trim(), documentId: file, skillId, workflowId: wfId };
    // Clear at once so the box is ready for the next thought; put it back if sending fails.
    setT(''); setFile(null); setSkill(null); setWf(null);
    start(async () => {
      try { await onSend(payload); }
      catch { setT(payload.text); setFile(payload.documentId); setSkill(payload.skillId); setWf(payload.workflowId); }
    });
  };
  const hint = !file && !skillId && !wfId && /\b(statement|cash break|breaks)\b/i.test(t);
  const docs = [...uploads.filter((u) => !data.documents.some((d) => d.id === u.id)), ...data.documents];
  const doc = docs.find((d) => d.id === file);
  const upload = (f: File | undefined) => {
    if (!f) return;
    setMenu(null); setUpMsg(null);
    if (f.size > 4 * 1024 * 1024) return setUpMsg('That PDF is over 4 MB. Try a smaller file.');
    const fd = new FormData(); fd.append('file', f);
    startUpload(async () => {
      const r = await uploadDocument(fd);
      if ('error' in r) return setUpMsg(r.error);
      setUploads((u) => [r.doc, ...u]); setFile(r.doc.id); focus();
    });
  };
  const wf = data.workflows.find((w) => w.id === wfId);
  const sk = data.skills.find((s) => s.id === skillId);

  return (
    <div ref={box} className={'composer' + (down ? ' opendown' : '')} style={{ position: 'relative' }} data-sending={pending || undefined}
      onKeyDown={(e) => {
        // Escape closes an open menu; from inside the menu, focus goes back to the button that opened it.
        if (e.key !== 'Escape' || !menu) return;
        e.preventDefault(); e.stopPropagation();
        const fromMenu = !!(e.target as HTMLElement).closest('.attachmenu');
        setMenu(null);
        if (fromMenu) box.current?.querySelector<HTMLElement>(`[data-menu="${menu === 'skills' ? 'skills' : 'plus'}"]`)?.focus();
      }}>
      {(doc || sk || wf) && (
        <div style={{ margin: '0 4px 8px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {wf && <span className="wfchip"><Icon name="flow" /> {wf.name}<button className="chipx" aria-label="Remove workflow" onClick={() => setWf(null)}><Icon name="x" /></button></span>}
          {sk && <span className="skillchip"><Icon name="leaf" /> {sk.name}<button className="chipx" aria-label="Remove skill" onClick={() => setSkill(null)}><Icon name="x" /></button></span>}
          {doc && <span className="filechip"><Icon name="file" /> {doc.fileName}<button className="chipx" aria-label="Remove file" onClick={() => setFile(null)}><Icon name="x" /></button></span>}
        </div>
      )}
      <textarea ref={input} id="composer-input" rows={1} placeholder={placeholder ?? 'Ask anything, or type @ to run a workflow or use a skill'} value={t} aria-label="Message"
        onChange={(e) => setT(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (showAt) { if (atW.length) pickWf(atW[0].id); else pickSkill(atS[0].id); } else go();
          }
        }} />
      {uploading && <p className="note" style={{ margin: '2px 6px 0' }}>Reading the PDF\u2026</p>}
      {upMsg && <p className="note" role="alert" style={{ margin: '2px 6px 0' }}>{upMsg}</p>}
      {heldNote && busy && <p className="note" role="status" style={{ margin: '2px 6px 0' }}>Tend is still answering. Send this when the answer is done, or press Stop.</p>}
      <input ref={fileInput} type="file" accept="application/pdf,.pdf" hidden aria-label="Upload a PDF" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
      {hint && <p className="note" style={{ margin: '2px 6px 0' }}>This sounds like Daily cash breaks. <button className="linkbtn" onClick={() => setWf('nda')}>Run the workflow</button>, or attach the statement with +.</p>}
      <div className="comprow">
        <button className="iconbtn" aria-label="Attach, run a workflow or add a skill" aria-haspopup="true" aria-expanded={menu === 'plus' || menu === 'wfs'} data-menu="plus" onClick={() => setMenu(menu ? null : 'plus')}><Icon name="plus" /></button>
        <button className="iconbtn" aria-label="Run a workflow or pick a skill" aria-haspopup="true" aria-expanded={menu === 'skills'} data-menu="skills" style={{ fontWeight: 600 }} onClick={() => setMenu(menu === 'skills' ? null : 'skills')}>@</button>
        <span className="demo">Sample documents are made up. Don’t upload real statements</span>
        <button className="send" aria-label="Send" disabled={!ready} onClick={go}><Icon name="send" /></button>
      </div>
      {menu === 'plus' && (
        <div className="attachmenu">
          <div className="mh">Attach a file</div>
          <button onClick={() => fileInput.current?.click()}><Icon name="plus" /><span>Upload a PDF<small>A cash statement or corporate action notice, up to 4 MB</small></span></button>
          {docs.map((d) => <button key={d.id} onClick={() => { setFile(d.id); setMenu(null); }}><Icon name="file" /><span>{d.fileName}<small>{d.uploaded ? 'Uploaded' : d.vendorKind ?? d.kind}</small></span></button>)}
          <div className="mh">Run a workflow</div>
          <button onClick={() => setMenu('wfs')}><Icon name="flow" /><span>Your workflows<small>{data.workflows.length} workflows, every step in one go</small></span></button>
          <div className="mh">Use one skill</div>
          <button onClick={() => setMenu('skills')}><Icon name="leaf" /><span>Your skills<small>{data.skills.length} skills, one step at a time</small></span></button>
        </div>
      )}
      {menu === 'wfs' && (
        <div className="attachmenu">
          <div className="mh">Run a workflow</div>
          {data.workflows.map((w) => <button key={w.id} onClick={() => pickWf(w.id)}><Icon name="flow" /><span>{w.name}<small>{w.steps.join(', then ')}</small></span></button>)}
        </div>
      )}
      {(menu === 'skills' || showAt) && (
        <div className="attachmenu">
          {(showAt ? atW : data.workflows).length > 0 && <><div className="mh">Workflows</div>{(showAt ? atW : data.workflows).map((w) => <button key={w.id} onClick={() => pickWf(w.id)}><Icon name="flow" /><span>{w.name}<small>{w.gap ? 'Stops at a step with no skill yet' : 'Runs every step'}</small></span></button>)}</>}
          {(showAt ? atS : data.skills).length > 0 && <><div className="mh">Skills</div>{(showAt ? atS : data.skills).map((s) => <button key={s.id} onClick={() => pickSkill(s.id)}><Icon name="leaf" /><span>{s.name}<small>{s.description}</small></span></button>)}</>}
        </div>
      )}
    </div>
  );
}
