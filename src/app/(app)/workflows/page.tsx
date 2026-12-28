import { PageLoading } from '@/components/page-loading';
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Suspense } from 'react';
import { and, eq, lte } from 'drizzle-orm';
import { getSession } from '@/lib/session';
import { workflowsWithSteps, allSkills, weekFor } from '@/lib/queries';
import { skillStatus, coverage, health } from '@/lib/stats';
import { proposals } from '@/db/schema';
import seedData from '@/db/seed-data.json';
import { WorkflowsView, type WfCardData, type SkillRowData, type SuggestedWfData } from '@/components/workflows-client';

const SRC_NAME: Record<string, string> = { outlook: 'Outlook', teams: 'Teams', servicenow: 'ServiceNow', coupa: 'Fund ledger', cal: 'Calendar', tend: 'Tend', sharepoint: 'SharePoint', erp: 'Settlements' };
const RECO: Record<string, string> = (seedData as any).reco;

async function View({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const s = await getSession();
  const [wfs, skills, week, sugg] = await Promise.all([
    workflowsWithSteps(s.db, 'sarah'),
    allSkills(s.db),
    weekFor(s.db, s.personaId),
    s.db.select().from(proposals).where(and(eq(proposals.personaId, 'sarah'), eq(proposals.kind, 'new_workflow'), eq(proposals.status, 'open'), lte(proposals.day, s.day))),
  ]);
  const byId = Object.fromEntries(skills.map((k) => [k.id, k]));
  const status = (id: string) => skillStatus(id, { toolkit: s.toolkit, autoRun: s.autoRun, week });

  const cards: WfCardData[] = wfs.map((w) => {
    const c = coverage(w, week);
    const apps = w.sources.map((x) => SRC_NAME[x.app] ?? x.app).filter((v, i, a) => a.indexOf(v) === i);
    return {
      id: w.id,
      name: w.name,
      isNew: w.isNew,
      sub: (w.perLabel || (w.perWeek ? `About ${w.perWeek} a week` : '')) + (apps.length ? ', from ' + apps.join(' and ') : ''),
      // A workflow Tend already did this week has run, even before its first logged run: say so instead of "No runs yet".
      health: w.outcomes.length || !c[0] ? health(w.outcomes) : { cls: 'ok', label: 'Ran this week' },
      coverage: `${c[0]} of ${c[1]} ${w.perWeek ? 'this week' : 'this month'}`,
      done: c[0],
      total: c[1],
      steps: w.steps.map((st) => {
        const sk = st.skillId ? byId[st.skillId] : null;
        const [label, cls] = sk ? status(sk.id) : ['', ''];
        return { name: st.name, kind: st.kind, skillId: sk?.id ?? null, cls, note: sk ? `${sk.name}. ${label}` : st.kind === 'you' ? 'Manual' : st.kind === 'tend' ? 'Automatic' : 'Create or fork a skill' };
      }),
    };
  });

  const mine = s.toolkit.concat(s.personaId === 'sarah' && byId.license && !s.toolkit.includes('license') ? ['license'] : []);
  const rows: SkillRowData[] = skills.map((k) => ({
    id: k.id,
    name: k.name,
    description: k.description,
    team: k.team,
    clearedFor: k.clearedFor,
    isNew: k.isNew,
    approval: k.approvalRequired,
    uses: k.stats.uses,
    accept: k.stats.accept,
    trend: k.stats.trend ?? '',
    learned: k.learnedThisWeek,
    myRuns: k.id === 'nda' ? 2 + week.statementRuns : 3,
  }));

  const recs = ['markup', 'clause', 'quotes'].filter((id) => !mine.includes(id) && byId[id]).map((id) => ({ id, name: byId[id].name, note: `${RECO[id]}. ${byId[id].description}` }));
  const suggested: SuggestedWfData[] = sugg.map((p) => ({ id: p.id, name: p.title, ev: p.detail ?? '', steps: ((p.diff as any)?.steps ?? []).map((x: any[]) => x[0]) }));

  return <WorkflowsView initialTab={tab} persona={s.personaId} cards={cards} skills={rows} mine={mine} recs={recs} hasCreditSkill={!!byId.license} suggested={suggested} />;
}

export default function Page(props: { searchParams: Promise<{ tab?: string }> }) {
  return <Suspense fallback={<PageLoading title="Workflows" />}><View searchParams={props.searchParams} /></Suspense>;
}
