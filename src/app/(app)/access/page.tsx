import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import { and, asc, eq, gte } from 'drizzle-orm';
import { getSession } from '@/lib/session';
import { workflowsWithSteps } from '@/lib/queries';
import { twinFacts, workflowPrefs, skills, runs, nights, proposals, workflows as workflowsTable } from '@/db/schema';
import { buildActivity } from '@/lib/activity';
import { AccessView, type Fact, type ActivityRow } from '@/components/access-client';

const WF_ORDER = ['nda', 'stmt', 'payq', 'accr', 'lic', 'notes'];

async function View() {
  const s = await getSession();
  const [facts, prefs, wfs, [nda]] = await Promise.all([
    s.db.select().from(twinFacts).where(eq(twinFacts.personaId, s.personaId)).orderBy(asc(twinFacts.id)),
    s.db.select().from(workflowPrefs).where(eq(workflowPrefs.personaId, s.personaId)),
    workflowsWithSteps(s.db, 'sarah'),
    s.db.select({ v: skills.liveVersion }).from(skills).where(and(eq(skills.id, 'nda'))),
  ]);
  const [runRows, nightRows, propRows, wfNames] = await Promise.all([
    s.db.select().from(runs).where(and(eq(runs.personaId, s.personaId), gte(runs.day, 0))),
    s.db.select().from(nights),
    s.db.select({ nightId: proposals.nightId, kind: proposals.kind }).from(proposals).where(eq(proposals.personaId, s.personaId)),
    s.db.select({ id: workflowsTable.id, name: workflowsTable.name }).from(workflowsTable),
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
  // What Tend did: this week's runs and overnight runs, then the seeded start of the week.
  const wfName = Object.fromEntries(wfNames.map((w) => [w.id, w.name]));
  const activity: ActivityRow[] = buildActivity({
    runs: runRows.map((r) => ({ day: r.day, startedAt: r.startedAt, title: r.title, workflow: r.workflowId ? wfName[r.workflowId] ?? null : null, status: r.status, auto: r.auto })),
    nights: nightRows.filter((n) => n.finishedAt).map((n) => ({ day: n.day, startedAt: n.startedAt, suggestions: propRows.filter((p) => p.nightId === n.id && p.kind !== 'info' && p.kind !== 'held').length })),
    treasury: s.personaId === 'sarah' && (nda?.v ?? 3) >= 5,
    seeded: [
      ['Mon', '07:40', 'Read 6 new custodian emails and sorted them into your workflows', 'Outlook'],
      ['Mon', '07:31', 'Read Priya\u2019s question in Teams', 'Teams'],
      ['Sun', '21:00', 'Learned from the day: no changes', 'Tend'],
    ],
  });
  const known = new Set((await s.db.select({ id: skills.id }).from(skills)).map((x) => x.id));
  const { memory, memoryMode, safely } = await import('@/lib/ai/memory');
  const remembered = await safely('list', () => memory().list(s.personaId), null);
  return <AccessView stages={wfs.slice().sort((a, b) => WF_ORDER.indexOf(a.id) - WF_ORDER.indexOf(b.id)).map((w) => ({ id: w.id, name: w.name, stage: w.id === 'nda' && s.autoRun ? 'On its own' : w.steps.some((st) => st.kind === 'gap' || (st.kind === 'skill' && (!st.skillId || !known.has(st.skillId)))) ? 'Draft' : 'With you', sources: w.sources.map((x) => x.app) }))} memories={{ mode: memoryMode(), items: remembered ?? [], failed: remembered === null }} work={section('work')} everywhere={section('everywhere')} rightNow={section('right_now')} workflows={workflows} access={s.access} activity={activity} />;
}

export default function Page() {
  return <Suspense fallback={<PageLoading title="Access" wide={false} />}><View /></Suspense>;
}
