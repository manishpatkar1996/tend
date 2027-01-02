import { PageLoading } from '@/components/page-loading';
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Suspense } from 'react';
import { skillId } from '@/lib/slugs';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, asc, desc, eq } from 'drizzle-orm';
import { getSession } from '@/lib/session';
import { skills, skillVersions, keepers, twinFacts } from '@/db/schema';
import seedData from '@/db/seed-data.json';
import { Icon } from '@/components/icon';
import { SkillTabs } from '@/components/skill-client';
import { versionLabel, wentLive } from '@/lib/version-status';
import { cashLessons } from '@/lib/skills/lessons';

const GOOD: Record<string, [string, string]> = (seedData as any).good;
const vs = (n: number) => `v1.${n}`;

async function View({ params }: { params: Promise<{ id: string }> }) {
  const id = skillId((await params).id);
  const s = await getSession();
  const [k] = await s.db.select().from(skills).where(eq(skills.id, id));
  if (!k) notFound();
  const [versions, keeperRows, prefs] = await Promise.all([
    s.db.select().from(skillVersions).where(eq(skillVersions.skillId, id)).orderBy(desc(skillVersions.version)),
    s.db.select().from(keepers).where(eq(keepers.skillId, id)).orderBy(asc(keepers.id)),
    s.db.select().from(twinFacts).where(and(eq(twinFacts.personaId, s.personaId), eq(twinFacts.section, 'skill'), eq(twinFacts.skillId, id))).orderBy(asc(twinFacts.id)),
  ]);
  const live = versions.find((v) => v.version === k.liveVersion);
  const body = live?.body || `---\nname: ${k.id}\ndescription: ${k.description}\ncleared_for: ${k.clearedFor}\n---\n# ${k.name}\n...`;
  // Read from the live rules, not the version: a flag alone makes v1.4 the Treasury lesson.
  const learned = cashLessons(body);
  const summary = k.id === 'nda'
    ? 'Matches every line on a custodian or prime broker cash statement to the fund ledger in 12 checks, quotes the statement line behind each one, and explains every break with the likely fix.' + (learned.fx ? ' It checks for an FX fee before calling a break timing.' : '') + (learned.ssi ? ' Changed settlement instructions go to Treasury to verify first.' : '')
    : k.description;
  const good = GOOD[k.id];
  const tryHref = `/chat?skill=${k.id}`;

  return (
    <div className="scrollarea"><div className="wrap wide">
      <Link className="btn ghost" style={{ paddingLeft: 0 }} href="/workflows?tab=all">All skills</Link>
      <div className="pagehead" style={{ margin: '6px 0 0' }}><h1>{k.name}</h1><span className="skillchip">{vs(k.liveVersion)}</span><Link className="btn pri" href={tryHref}>Try it</Link></div>
      <p style={{ marginTop: 8, maxWidth: '70ch' }}>{summary}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        <span className="badge"><Icon name="shield" /> Cleared for: {k.clearedFor}</span>
        {k.approvalRequired && <span className="badge"><Icon name="lock" /> Changes need approval</span>}
        {k.isNew && <span className="badge">New, not yet checked</span>}
      </div>
      <div className="gna">
        <div><span className="k">Good at</span>{good ? good[0] : k.description}</div>
        <div><span className="k">Not for</span>{k.notFor || 'Not set yet'}</div>
        <div><span className="k">Try saying</span>{good ? good[1] : '\u201cHelp me with this\u201d and attach the document'}</div>
      </div>
      <SkillTabs
        skill={{ id: k.id, name: k.name, description: k.description, clearedFor: k.clearedFor, notFor: k.notFor, inputs: k.inputs, outcome: k.outcomeMetric, version: vs(k.liveVersion), approval: k.approvalRequired, stats: k.stats }}
        timeline={versions.filter((v) => v.status !== 'checking').map((v) => ({ n: v.version, version: vs(v.version), change: v.change, source: v.source, when: v.whenLabel, check: v.check, undone: v.status === 'undone', note: wentLive(v.status) ? null : versionLabel(v.status), canUndo: v.status === 'live' && ['Monday', 'Tuesday', 'Wednesday', 'Thursday'].includes(v.whenLabel ?? '') }))}
        keepers={keeperRows.map((x, i) => ({ id: x.id, label: x.label, note: i === 0 ? 'Accepted by Sarah' : x.expert ? 'Agreed by the team' : 'Accepted by Mike', pinned: x.pinned }))}
        prefs={prefs.map((p) => ({ id: p.id, text: p.text, source: p.source, learned: p.status === 'learned' }))}
        body={body}
      />
    </div></div>
  );
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<PageLoading />}><View params={props.params} /></Suspense>;
}
