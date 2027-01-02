'use client';
import { useState, useTransition } from 'react';
import { answerAutoRun } from '@/app/actions';
import { ON_ITS_OWN_BAR } from '@/lib/autonomy';

/** Always mounted on Home so the answer stays on screen after the refresh hides the question. */
export function AutoRunAsk({ ask }: { ask: boolean }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  if (said) return <section className="panel trustask"><p className="desc" role="status">{said}</p></section>;
  if (!ask) return null;
  return (
    <section className="panel trustask" style={pending ? { opacity: 0.6 } : undefined}>
      <h2>Let Daily cash breaks run on its own?</h2>
      <p className="desc" style={{ margin: '6px 0 10px' }}>It has earned it: {ON_ITS_OWN_BAR}.</p>
      <p className="desc" style={{ marginBottom: 12 }}>On its own, new statements are matched as they arrive and wait for you on Home. You still clear every break, and you can step back to reviewing every run at any time in its Settings.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn pri" disabled={pending} onClick={() => start(async () => { await answerAutoRun(true); setSaid('On its own is on. New statements are matched as they arrive.'); })}>Let it run on its own</button>
        <button className="btn" disabled={pending} onClick={() => start(async () => { await answerAutoRun(false); setSaid('OK. Every run still waits for your review. To let it run on its own later, open Daily cash breaks and go to Settings.'); })}>Not yet</button>
      </div>
    </section>
  );
}

/** All eight lessons under the Next lesson card: done, next, and to come. */
export function LessonList({ lessons }: { lessons: { n: number; title: string; kind: string; done: boolean; next: boolean }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 10 }}>
      <button className="linkbtn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide all lessons' : 'See all lessons'}</button>
      {open && <ol className="lessonlist">{lessons.map((l) => <li key={l.n} className={l.done ? 'done' : l.next ? 'next' : ''}><span className="tnum">{l.done ? '\u2713' : l.n}</span><span>{l.title}<small>{l.kind}</small></span></li>)}</ol>}
    </div>
  );
}
