import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import { getSession } from '@/lib/session';
import { skillNames, statementToTry, workflowsWithSteps } from '@/lib/queries';
import { Onboarding } from '@/components/onboarding';

async function View() {
  const s = await getSession();
  const [ws, sk, tryIt] = await Promise.all([workflowsWithSteps(s.db, s.personaId), skillNames(s.db), statementToTry(s.db, s.personaId, s.day, s.autoRun)]);
  return <Onboarding first={s.persona.first} tryLabel={tryIt?.label ?? null} workflows={ws.map((w) => ({ id: w.id, name: w.name, evidence: w.description, per: w.perLabel ?? (w.perWeek ? `~${w.perWeek} a week` : 'Added by you'), isNew: w.isNew, timeBefore: w.timeBefore, timeWith: w.timeWith, steps: w.steps.filter((x) => x.kind !== 'tend' || !/^Gather/i.test(x.name)).map((x) => ({ name: x.name, kind: x.kind, skill: x.skillId ? sk[x.skillId] ?? null : null })) }))} />;
}

export default function Page() {
  return <Suspense fallback={<PageLoading wide={false} />}><View /></Suspense>;
}
