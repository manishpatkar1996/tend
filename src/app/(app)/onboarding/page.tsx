import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import { getSession } from '@/lib/session';
import { statementToTry, workflowsWithSteps } from '@/lib/queries';
import { Onboarding } from '@/components/onboarding';
import { spottedWork } from '@/lib/setup';

async function View() {
  const s = await getSession();
  const [ws, tryIt, spotted] = await Promise.all([workflowsWithSteps(s.db, s.personaId), statementToTry(s.db, s.personaId, s.day, s.autoRun), spottedWork(s.db, s.personaId, s.day)]);
  return <Onboarding first={s.persona.first} spotted={spotted} tryIt={tryIt ? { label: tryIt.label, workflowId: tryIt.workflowId } : null} workflows={ws.map((w) => ({ id: w.id, name: w.name, evidence: w.description, per: w.perLabel ?? (w.perWeek ? `~${w.perWeek} a week` : 'Added by you'), isNew: w.isNew, timeBefore: w.timeBefore, timeWith: w.timeWith }))} />;
}

export default function Page() {
  return <Suspense fallback={<PageLoading wide={false} />}><View /></Suspense>;
}
