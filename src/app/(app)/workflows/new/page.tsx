import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { getSession } from '@/lib/session';
import * as t from '@/db/schema';
import { NewWorkflowForm, type Draft, type EditStep } from '@/components/flow-editor';

type Sugg = { steps: [string, string, string | null, string][]; src: Record<string, boolean>; inputs: [string, string, string, string][] };
const toSteps = (d: Sugg): EditStep[] => d.steps.map(([name, kind, skillId, description]) => ({ name, kind, skillId, description: description ?? '', whenText: '', produces: '', gate: kind === 'you' }));
const toInputs = (d: Sugg) => d.inputs.map(([name, format, from, required]) => ({ name, format, from, required }));
const KEYWORDS: Record<string, string> = { 'sw-vsetup': 'settlement instruction ssi broker bank change', 'sw-trueup': 'broker commission rate card' };

async function View({ searchParams }: { searchParams: Promise<{ from?: string; name?: string }> }) {
  const { from, name } = await searchParams;
  const s = await getSession();
  const skills = (await s.db.select().from(t.skills)).map((k) => ({ id: k.id, name: k.name }));
  const sugg = await s.db.select().from(t.proposals).where(and(eq(t.proposals.personaId, s.personaId), eq(t.proposals.kind, 'new_workflow')));
  const picked = sugg.find((p) => p.id === from || p.id === `sw-${from}`);
  const draft: Draft = picked
    ? { suggestionId: picked.id, name: picked.title, description: picked.detail ?? '', steps: toSteps(picked.diff as Sugg), sources: Object.keys((picked.diff as Sugg).src).filter((k) => (picked.diff as Sugg).src[k]), inputs: toInputs(picked.diff as Sugg) }
    : { suggestionId: null, name: (name ?? '').slice(0, 80), description: '', steps: [], sources: [], inputs: [] };
  return (
    <div className="scrollarea"><div className="wrap">
      <Link className="btn ghost" style={{ paddingLeft: 0 }} href="/workflows">All workflows</Link>
      <h1 className="hello" style={{ marginTop: 6 }}>{picked ? 'Set up a suggested workflow' : 'Create a workflow'}</h1>
      <p className="sub">Describe the work. Tend drafts the steps from how you&rsquo;ve done it before; you adjust them.</p>
      <NewWorkflowForm draft={draft} skills={skills} suggestions={sugg.map((p) => ({ name: p.title, keywords: KEYWORDS[p.id] ?? '', steps: toSteps(p.diff as Sugg), inputs: toInputs(p.diff as Sugg), sources: [] }))} />
    </div></div>
  );
}

export default function Page(props: { searchParams: Promise<{ from?: string; name?: string }> }) {
  return <Suspense fallback={<PageLoading title="Create a workflow" wide={false} />}><View searchParams={props.searchParams} /></Suspense>;
}
