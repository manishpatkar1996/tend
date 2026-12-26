import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import { and, asc, eq } from 'drizzle-orm';
import { getSession } from '@/lib/session';
import { workflowsWithSteps } from '@/lib/queries';
import { twinFacts, workflowPrefs, skills } from '@/db/schema';
import { TwinView, type Fact, type ActivityRow } from '@/components/twin-client';

const WF_ORDER = ['nda', 'stmt', 'payq', 'accr', 'lic', 'notes'];

async function View() {
  const s = await getSession();
  const [facts, prefs, wfs, [nda]] = await Promise.all([
    s.db.select().from(twinFacts).where(eq(twinFacts.personaId, s.personaId)).orderBy(asc(twinFacts.id)),
    s.db.select().from(workflowPrefs).where(eq(workflowPrefs.personaId, s.personaId)),
    workflowsWithSteps(s.db, 'sarah'),
    s.db.select({ v: skills.liveVersion }).from(skills).where(and(eq(skills.id, 'nda'))),
  ]);
  const toFact = (f: typeof facts[number]): Fact => ({ id: f.id, text: f.text, source: f.source, when: f.when, used: f.usedCount, expires: f.expiresLabel, conflict: f.conflict, learned: f.status === 'learned' });
  const section = (k: string) => facts.filter((f) => f.section === k).map(toFact);
  const sorted = wfs.slice().sort((a, b) => WF_ORDER.indexOf(a.id) - WF_ORDER.indexOf(b.id));
  const mine = s.personaId === 'sarah' ? sorted : sorted.slice(0, 2);
  const skillFacts = facts.filter((f) => f.section === 'skill');
  const workflows = mine.map((w) => {
    const ids = w.steps.map((st) => st.skillId).filter(Boolean);
    return { id: w.id, name: w.name, prefs: prefs.filter((p) => p.workflowId === w.id).length + skillFacts.filter((f) => ids.includes(f.skillId)).length };
  });
  // What the twin did. Run activity is logged from the runner (M2); until then, the seeded week and anything the story has changed.
  const activity: ActivityRow[] = [
    ...((nda?.v ?? 3) >= 5 ? [['Wed', '06:58', 'Opened a ticket for Treasury: Halyard bank change', 'ServiceNow'] as ActivityRow] : []),
    ['Mon', '07:40', 'Read 6 new emails in the AP inbox and sorted them into your workflows', 'Outlook'],
    ['Mon', '07:31', 'Read Priya\u2019s question in Teams', 'Teams'],
    ['Sun', '21:00', 'Overnight run: no changes', 'Tend'],
  ];
  return <TwinView work={section('work')} everywhere={section('everywhere')} rightNow={section('right_now')} workflows={workflows} access={s.access} activity={activity} />;
}

export default function Page() {
  return <Suspense fallback={<PageLoading title="Your twin" wide={false} />}><View /></Suspense>;
}
