import Link from 'next/link';
import { TaskButton } from './chat-client';
import { DAYS } from '@/lib/session';
import { type Impact as ImpactData, DAY_SHORT, PEERS, PEER_MAX, PEER_MEDIAN, barHeight } from '@/lib/stats';
import { Icon } from './icon';
import { skillPath } from '@/lib/slugs';

/** "This week with AI" on Home: hours back, tiles, peers and the next skill to try. */
export function Impact({ imp, day, nextSkill, nextTask }: { imp: ImpactData; day: number; nextSkill: { id: string; name: string } | null; nextTask: { id: string; title: string } | null }) {
  const pct = (x: number) => (x / PEER_MAX) * 100 + '%';
  return (
    <section className="impact" aria-label="This week with AI">
      <div className="qh"><h2>This week with AI</h2><span className="desc">{DAYS[day]}, sample data</span></div>
      <div className="impgrid">
        <div className="nstar">
          <span className="desc">Hours back this week</span>
          <b>{imp.hours} h</b>
          <span className="desc">Up from {imp.lastWeek} h last week. Time saved on work done with a workflow, measured against your own times before Tend.</span>
          <div className="daybars">
            {DAY_SHORT.map((d, i) => (
              <div key={d}><i style={{ height: barHeight(imp.days[i]) + 'px', opacity: imp.days[i] ? undefined : 0.25 }} /><span>{d}</span></div>
            ))}
          </div>
        </div>
        <div className="imptiles">
          <div className="stat"><b>{imp.done} of {imp.total}</b><span>Tasks done with a workflow ({Math.round((imp.done / imp.total) * 100)}%)</span></div>
          <div className="stat"><b>{imp.used} of {imp.toolkitSize}</b><span>Skills in your workflows you used</span></div>
          <div className="stat"><b>{imp.streak} days</b><span>In a row with Tend</span></div>
          <div className="stat"><b>{imp.helped}</b><span>Colleagues helped by your fixes</span></div>
        </div>
        <div className="peers">
          <span className="desc">Compared with 13 operations analysts</span>
          <div className="peerline">
            {PEERS.map((x, i) => <i key={i} style={{ left: pct(x) }} />)}
            <em style={{ left: pct(Math.min(imp.hours, PEER_MAX)) }}><span>You</span></em>
            <u style={{ left: pct(PEER_MEDIAN) }} />
          </div>
          <div className="peerscale"><span>0 h</span><span>Median {PEER_MEDIAN} h</span><span>7 h</span></div>
          <p style={{ marginTop: 8 }}>You’re ahead of {imp.ahead} of 13 this week.</p>
          <table className="wftab"><tbody>
            {imp.rows.map(([n, a, b, h]) => (
              <tr key={n}><td>{n}</td><td><span className="track"><i style={{ width: (a / b) * 100 + '%' }} /></span></td><td className="n">{a} of {b}</td><td className="n">{h} h</td></tr>
            ))}
          </tbody></table>
        </div>
      </div>
      {nextSkill && (
        <div className="impnext">
          <span className="ic av" style={{ borderRadius: 8 }}><Icon name="leaf" /></span>
          <div><b>Next: try {nextSkill.name}</b><span className="desc">{nextTask ? `On “${nextTask.title}”. ` : ''}Analysts who use it get about 30 minutes back each time.</span></div>
          {nextTask ? <TaskButton taskId={nextTask.id} label="Try it now" /> : <Link className="btn" href={skillPath(nextSkill.id)}>See the skill</Link>}
        </div>
      )}
    </section>
  );
}
