import { Suspense } from 'react';
import { requestDb } from '@/lib/session';
import { workflows, workflowSteps } from '@/db/schema';

async function List() {
  const db = await requestDb();
  const ws = await db.select().from(workflows);
  const steps = await db.select().from(workflowSteps).orderBy(workflowSteps.position);
  return (
    <div className="list" style={{ marginTop: 16 }}>
      {ws.map((w) => (
        <div className="lrow" key={w.id}><span className="t"><b>{w.name}</b><br /><small>{steps.filter((s) => s.workflowId === w.id).map((s) => s.name).join(' → ')}</small></span></div>
      ))}
    </div>
  );
}

export default function Page() {
  return <div className="scrollarea"><div className="wrap wide"><h1 className="hello">Workflows</h1><p className="sub">The full page arrives in M1.</p><Suspense fallback={null}><List /></Suspense></div></div>;
}
