import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import { and, eq } from 'drizzle-orm';
import { getSession } from '@/lib/session';
import { composerData, tasksFor, workflowNames } from '@/lib/queries';
import * as t from '@/db/schema';
import { Icon } from '@/components/icon';
import { SrcTag } from '@/components/src-tag';
import { RunWorkflowCard, StartChip, StartComposer, TaskRowButton } from '@/components/chat-client';

async function EmptyChat({ searchParams }: { searchParams: Promise<{ skill?: string; workflow?: string }> }) {
  const sp = await searchParams;
  const s = await getSession();
  const [data, tasks, wf, chats] = await Promise.all([
    composerData(s.db, s.personaId, s.toolkit),
    tasksFor(s.db, s.personaId, s.day, s.autoRun),
    workflowNames(s.db),
    s.db.select().from(t.chats).where(and(eq(t.chats.personaId, s.personaId))),
  ]);
  const todays = tasks.filter((x) => x.grp !== 'waiting' && (x.documentId || x.skillId)).slice(0, 3);
  const lark = chats.find((c) => c.documentId === 'larkspur');
  const corv = chats.find((c) => c.documentId === 'corvane');
  const line = corv && s.day >= 2 ? 'Yesterday\u2019s Halden instruction change went to Treasury.' : lark ? 'Last time you ran Daily cash breaks on the Northbridge statement.' : 'Run a workflow, use one skill, or just ask.';
  return (
    <div className="scrollarea"><div className="wrap" style={{ paddingTop: '7vh' }}>
      <h1 className="hello" style={{ textAlign: 'center' }}>What&rsquo;s next, {s.persona.first}?</h1>
      <p className="sub" style={{ textAlign: 'center' }}>{line}</p>
      <div style={{ marginTop: 22 }}><StartComposer data={data} down initial={{ skillId: data.skills.some((k) => k.id === sp.skill) ? sp.skill : null, workflowId: data.workflows.some((w) => w.id === sp.workflow) ? sp.workflow : null }} /></div>
      {todays.length > 0 && (
        <div className="ecsec"><h3>Pick up today&rsquo;s work</h3><div className="list">
          {todays.map((it) => (
            <TaskRowButton key={it.id} taskId={it.id}>
              <span className="t"><b>{it.title}</b><span className="ecmeta"><SrcTag app={it.sourceApp} where={it.sourceWhere} />{it.workflowId && wf[it.workflowId] && <span className="wfmini"><Icon name="flow" /> {wf[it.workflowId]}</span>}</span></span>
              <span className="desc">{it.action}</span>
            </TaskRowButton>
          ))}
        </div></div>
      )}
      <div className="ecsec"><h3>Run a workflow</h3><p className="desc">Every step in one go: inputs, the skills, your review, the follow-up.</p>
        <div className="rungrid">{data.workflows.slice(0, 4).map((w) => <RunWorkflowCard key={w.id} id={w.id} name={w.name} steps={w.steps} />)}</div></div>
      <div className="ecsec"><h3>Or use one skill</h3>
        <div className="chips" style={{ marginTop: 6 }}>
          {data.skills.slice(0, 5).map((k) => <StartChip key={k.id} input={{ skillId: k.id }} icon="leaf">{k.name}</StartChip>)}
          <StartChip input={{ text: 'How do I use you for cash breaks?' }} icon="spark">How do I use this?</StartChip>
        </div></div>
    </div></div>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<{ skill?: string; workflow?: string }> }) {
  return <Suspense fallback={<PageLoading wide={false} chat />}><EmptyChat searchParams={searchParams} /></Suspense>;
}
