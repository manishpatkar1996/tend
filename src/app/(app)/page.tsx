import { Suspense } from 'react';
import Link from 'next/link';
import { getSession, DAYS } from '@/lib/session';
import { tasksFor, workflowNames, skillNames, openProposals } from '@/lib/queries';
import { Icon } from '@/components/icon';
import { SrcTag } from '@/components/src-tag';

const TYPE_ICON: Record<string, string> = { nda: 'file', markup: 'file', license: 'file', followup: 'send', message: 'chat', compliance: 'shield', insight: 'chart', ready: 'check' };
const GROUPS: [string, string][] = [['needs', 'Needs you'], ['ready', 'Ready for you'], ['waiting', 'Waiting on others']];

async function HomeView() {
  const s = await getSession();
  const [tasks, wf, sk, props] = await Promise.all([tasksFor(s.db, s.personaId, s.day, s.autoRun), workflowNames(s.db), skillNames(s.db), openProposals(s.db, s.personaId, s.day)]);
  const needs = tasks.filter((x) => x.grp === 'needs').length;
  const ready = tasks.filter((x) => x.grp === 'ready').length;
  const first = tasks.find((x) => x.grp === 'needs');
  const improve = props.filter((p) => !['new_workflow', 'add_step', 'input_change', 'workflow_change'].includes(p.kind));
  return (
    <div className="scrollarea"><div className="wrap wide">
      <h1 className="hello">{s.day === 0 ? 'Good morning' : 'Morning'}, {s.persona.first}</h1>
      <p className="sub">{DAYS[s.day]}. {needs ? `${needs} thing${needs > 1 ? 's' : ''} need${needs > 1 ? '' : 's'} you today` : 'Nothing needs you right now'}{ready ? `, ${ready} ready for review` : ''}.</p>
      <div className="homelay">
        <div className="homemain">
          {GROUPS.map(([g, label]) => {
            const items = tasks.filter((x) => x.grp === g);
            if (!items.length) return null;
            return (
              <section className="qsec" key={g}>
                <div className="qh"><h2>{label}</h2><span className="desc">{items.length}</span></div>
                <div className="list">
                  {items.map((it) => (
                    <div key={it.id} className={'qrow' + (g === 'waiting' ? ' muted' : '')} data-task={it.id}>
                      <span className="qi"><Icon name={TYPE_ICON[it.type] || 'file'} /></span>
                      <div className="qbody">
                        <div className="qsrc"><SrcTag app={it.sourceApp} where={it.sourceWhere} /><span className="desc">{it.meta}</span></div>
                        <div className="qt">{it.title}{it.result && <span className="pill" style={{ marginLeft: 4 }}>{it.result}</span>}</div>
                        {(it.workflowId || it.skillId) && (
                          <div className="qx">
                            {it.workflowId && <span className="wfmini"><Icon name="flow" /> {wf[it.workflowId]}</span>}
                            {it.skillId && <span className="mini"><Icon name="leaf" /> {sk[it.skillId]}</span>}
                            {!it.skillId && it.workflowId === 'lic' && <span className="mini gapmini">No skill yet</span>}
                          </div>
                        )}
                        {it.coach && <div className="coach">{it.coach}</div>}
                      </div>
                      {it.action && <Link className={'btn' + (it === first ? ' pri' : '')} href={`/chat?task=${it.id}`}>{it.action}</Link>}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        <aside className="homerail">
          {s.personaId !== 'alex' && (
            <section className="panel">
              <div className="qh" style={{ margin: '0 0 4px' }}><h2>Things to improve</h2><span className="desc">{improve.filter((p) => p.status === 'open').length} to review</span></div>
              <p className="desc" style={{ fontSize: 13, marginBottom: 4 }}>Nothing changes until you accept.</p>
              {improve.map((x) => (
                <div className="ritem" key={x.id}><span className="ic"><Icon name="spark" /></span><div><div>{x.title}</div>{x.detail && <div className="desc" style={{ fontSize: 13, marginTop: 2 }}>{x.detail}</div>}{x.tag && <div className="imptag">{x.tag}</div>}</div></div>
              ))}
            </section>
          )}
        </aside>
      </div>
      <p className="demo" style={{ marginTop: 14 }}>Sources are Outlook, Teams, Coupa and ServiceNow. All data is made up.</p>
    </div></div>
  );
}

export default function Home() {
  return <Suspense fallback={<div className="scrollarea"><div className="wrap wide"><p className="sub">Loading…</p></div></div>}><HomeView /></Suspense>;
}
