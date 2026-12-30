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
  // A skill opened from the library with Try can be used here even before it's in her own skills.
  const toolkit = sp.skill && !s.toolkit.includes(sp.skill) ? [...s.toolkit, sp.skill] : s.toolkit;
  const [data, tasks, wf, chats] = await Promise.all([
    composerData(s.db, s.personaId, toolkit),
    tasksFor(s.db, s.personaId, s.day, s.autoRun),
    workflowNames(s.db),
    s.db.select().from(t.chats).where(and(eq(t.chats.personaId, s.personaId))),
  ]);
  const pickedWf = data.workflows.find((w) => w.id === sp.workflow) ?? null;
  // From a workflow's Run button: today's items for that workflow come first, so one click starts it on the right one.
  const forWf = pickedWf ? tasks.filter((x) => x.workflowId === pickedWf.id && x.grp !== 'waiting' && !x.later) : [];
  const todays = [...forWf, ...tasks.filter((x) => !forWf.includes(x) && x.grp !== 'waiting' && (x.documentId || x.skillId))].slice(0, 3);
  const lark = chats.find((c) => c.documentId === 'larkspur');
  const corv = chats.find((c) => c.documentId === 'corvane');
  const line = corv && s.day >= 2 ? 'Yesterday\u2019s Halden instruction change went to Treasury.' : lark ? 'Last time you ran Daily cash breaks on the Northbridge statement.' : 'Run a workflow, use one skill, or just ask.';
  return (
    <div className="scrollarea"><div className="wrap" style={{ paddingTop: '7vh' }}>
      <h1 className="hello" style={{ textAlign: 'center' }}>What&rsquo;s next, {s.persona.first}?</h1>
      <p className="sub" style={{ textAlign: 'center' }}>{line}</p>
      <div style={{ marginTop: 22 }}><StartComposer data={data} down initial={{ skillId: data.skills.some((k) => k.id === sp.skill) ? sp.skill : null, workflowId: data.workflows.some((w) => w.id === sp.workflow) ? sp.workflow : null }} /></div>
      {pickedWf && (
        <p className="readyhint" role="status">{forWf.length
          ? <>Run <b>{pickedWf.name}</b> on today&rsquo;s item below, or attach a different one with +.</>
          : <>Nothing for <b>{pickedWf.name}</b> came in today. Attach the item with +, or describe it, then send.</>}</p>
      )}
      {todays.length > 0 && (
        <div className="ecsec"><h2>{forWf.length ? `Today\u2019s ${pickedWf!.name.toLowerCase()}` : 'Pick up today\u2019s work'}</h2><div className="list">
          {todays.map((it) => (
            <TaskRowButton key={it.id} taskId={it.id} highlight={forWf.includes(it)}>
              <span className="t"><b>{it.title}</b><span className="ecmeta"><SrcTag app={it.sourceApp} where={it.sourceWhere} />{it.workflowId && wf[it.workflowId] && <span className="wfmini"><Icon name="flow" /> {wf[it.workflowId]}</span>}</span></span>
              <span className="desc">{it.action}</span>
            </TaskRowButton>
          ))}
        </div></div>
      )}
      <div className="ecsec"><h2>Run a workflow</h2><p className="desc">Every step in one go: inputs, the skills, your review, the follow-up.</p>
        <div className="rungrid">{data.workflows.slice(0, 4).map((w) => <RunWorkflowCard key={w.id} id={w.id} name={w.name} steps={w.steps} />)}</div></div>
      <div className="ecsec"><h2>Or use one skill</h2>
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
