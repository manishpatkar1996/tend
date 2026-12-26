'use client';
import { useState, useTransition } from 'react';
import { answerAutoRun } from '@/app/actions';

/** Always mounted on Home so the answer stays on screen after the refresh hides the question. */
export function AutoRunAsk({ ask }: { ask: boolean }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  if (said) return <section className="panel trustask"><p className="desc" role="status">{said}</p></section>;
  if (!ask) return null;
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
