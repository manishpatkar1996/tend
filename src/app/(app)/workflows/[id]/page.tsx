import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { requestDb } from '@/lib/session';
import { workflows } from '@/db/schema';

async function View({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await requestDb();
  const [w] = await db.select().from(workflows).where(eq(workflows.id, id));
  if (!w) notFound();
  return (
    <div className="scrollarea"><div className="wrap wide">
      <Link className="btn ghost" style={{ paddingLeft: 0 }} href="/workflows">All workflows</Link>
      <h1 className="hello">{w.name}</h1>
      <p className="sub">{w.description}. The full workflow page arrives later in M1.</p>
    </div></div>
  );
}

export default function Page(props: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={null}><View params={props.params} /></Suspense>;
}
