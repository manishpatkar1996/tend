'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { answerAutoRun } from '@/app/actions';
import { Icon } from './icon';

/** The Home composer. Sends the question to a new chat (the chat itself arrives in M2). */
export function HomeComposer({ placeholder }: { placeholder: string }) {
  const [t, setT] = useState('');
  const router = useRouter();
  const go = () => { if (t.trim()) router.push('/chat?q=' + encodeURIComponent(t.trim())); };
  return (
    <div className="composer opendown" style={{ position: 'relative' }}>
      <textarea id="composer-input" rows={1} placeholder={placeholder} value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } }} aria-label="Message" />
      <div className="comprow">
        <span className="demo">Sample documents are made up</span>
        <button className="send" aria-label="Send" disabled={!t.trim()} onClick={go}><Icon name="send" /></button>
      </div>
    </div>
  );
}

export function AutoRunAsk() {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  if (said) return <section className="panel trustask"><p className="desc" role="status">{said}</p></section>;
  return (
    <section className="panel trustask" style={pending ? { opacity: 0.6 } : undefined}>
      <h2>Run Check a vendor invoice automatically?</h2>
      <p className="desc" style={{ margin: '6px 0 10px' }}>You accepted 5 of its checks this week and left 91% of findings as they were. Nothing was missed since v1.5.</p>
      <p className="desc" style={{ marginBottom: 12 }}>With auto-run on, new invoices are checked as they arrive and wait for you in Ready for you. You still approve every payment.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn pri" disabled={pending} onClick={() => start(async () => { await answerAutoRun(true); setSaid('Auto-run is on. New invoices are checked as they arrive.'); })}>Turn on auto-run</button>
        <button className="btn" disabled={pending} onClick={() => start(async () => { await answerAutoRun(false); setSaid('OK. Tend will ask again after a few more checks.'); })}>Not yet</button>
      </div>
    </section>
  );
}
