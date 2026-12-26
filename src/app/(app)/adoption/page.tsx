import { Suspense } from 'react';
import { requestDb, DAYS } from '@/lib/session';
import { helpedBy } from '@/lib/queries';
import { skills, skillVersions, demoState } from '@/db/schema';
import { AdoptionView, type LogRow } from '@/components/adoption-client';

async function View({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const db = await requestDb();
  const [skillRows, versions, helped, [state]] = await Promise.all([db.select({ id: skills.id, name: skills.name }).from(skills), db.select().from(skillVersions), helpedBy(db, 'sarah'), db.select({ picks: demoState.picks }).from(demoState)]);
  const name = Object.fromEntries(skillRows.map((s) => [s.id, s.name]));
  // Changes learned this week carry a demo day as their label; the cash-break change is from earlier in the week (sample).
  const log: LogRow[] = versions
    .filter((v) => DAYS.includes(v.whenLabel ?? ''))
    .sort((a, b) => b.version - a.version)
    .map((v) => ({ skill: name[v.skillId], sid: v.skillId, v: v.version, change: v.change, source: v.source, undone: v.status === 'undone' }))
    .concat([{ skill: 'Explain a cash break', sid: 'cashbreak', v: 5, change: 'FX tolerance 5 bps', source: 'Overnight, from 4 people\u2019s edits', undone: false }]);
  return <AdoptionView initialTab={tab} log={log} helped={helped} skills={skillRows} picks={state?.picks ?? {}} />;
}

export default function Page(props: { searchParams: Promise<{ tab?: string }> }) {
  return <Suspense fallback={<div className="scrollarea"><div className="wrap wide"><h1 className="hello">Adoption</h1></div></div>}><View searchParams={props.searchParams} /></Suspense>;
}
