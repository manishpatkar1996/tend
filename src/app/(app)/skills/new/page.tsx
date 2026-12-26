import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { requestDb } from '@/lib/session';
import { skills } from '@/db/schema';
import { NewSkillOptions } from '@/components/new-skill';

async function View() {
  const db = await requestDb();
  const forked = (await db.select({ id: skills.id }).from(skills).where(eq(skills.id, 'license'))).length > 0;
  return (
    <div className="scrollarea"><div className="wrap">
      <Link className="btn ghost" style={{ paddingLeft: 0 }} href="/workflows?tab=all">All skills</Link>
      <h1 className="hello" style={{ marginTop: 6 }}>New skill</h1>
      <p className="sub">Start from something that already works when you can.</p>
      <NewSkillOptions forked={forked} />
    </div></div>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading title="New skill" wide={false} />}><View /></Suspense>;
}
