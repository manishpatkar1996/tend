import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { and, asc, eq } from 'drizzle-orm';
import { getSession } from '@/lib/session';
import { docMeta, composerData } from '@/lib/queries';
import * as t from '@/db/schema';
import { draftShown, sinceLatestReview } from '@/lib/chat/draft-shown';
import { ChatView, type ChatMsg, type DocInfo, type SkillInfo } from '@/components/chat-client';

/** Messages from the last few seconds animate in. */
const isFresh = (d: Date) => Date.now() - d.getTime() < 6000;

/** Where a workflow run on a statement is: Inputs, Match, Your review, Custodian query, Done. */
function stageOf(msgs: { kind: string; payload: Record<string, unknown> }[]) {
  // A re-run in the same chat starts again from its own review: only what came after the latest review counts.
  if (draftShown(msgs)) return 4;
  const r = msgs.filter((m) => m.kind === 'review').pop();
  if (r?.payload.accepted) return sinceLatestReview(msgs).some((m) => m.kind === 'note') ? 4 : 3;
  if (r) return 2;
  if (msgs.some((m) => m.kind === 'form' && m.payload.done)) return 1;
  return 0;
}

async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  const [chat] = await s.db.select().from(t.chats).where(and(eq(t.chats.id, id), eq(t.chats.personaId, s.personaId)));
  if (!chat) notFound();
  const [rows, skills, docs, wfs, chats, data] = await Promise.all([
    s.db.select().from(t.chatMessages).where(eq(t.chatMessages.chatId, id)).orderBy(asc(t.chatMessages.id)),
    s.db.select().from(t.skills),
    s.db.select(docMeta).from(t.documents),
    s.db.select().from(t.workflows),
    s.db.select().from(t.chats).where(eq(t.chats.personaId, s.personaId)),
    composerData(s.db, s.personaId, s.toolkit),
  ]);
  const msgs: ChatMsg[] = rows.map((m) => ({ id: m.id, kind: m.kind, payload: m.payload, fresh: isFresh(m.createdAt) }));
  const skillMap: Record<string, SkillInfo> = Object.fromEntries(skills.map((k) => [k.id, { name: k.name, version: k.liveVersion, cleared: k.clearedFor }]));
  const docMap: Record<string, DocInfo> = Object.fromEntries(docs.map((d) => [d.id, { id: d.id, fileName: d.fileName, who: d.who, title: d.title, kind: d.kind, lines: d.lines, couldnt: d.couldnt }]));
  const used = new Set(chats.map((c) => c.documentId));
  const pickable = ['larkspur', 'corvane'].filter((k) => !used.has(k) && (k === 'larkspur' || s.day >= 1));
  const wf = chat.workflowId ? wfs.find((w) => w.id === chat.workflowId) : null;
  const statementRun = chat.workflowId === 'nda' && chat.documentId !== 'license' && msgs.some((m) => m.kind === 'inputs');
  return <ChatView chat={{ id: chat.id, title: chat.title, documentId: chat.documentId }} wf={wf ? { id: wf.id, name: wf.name } : null} skillId={chat.skillId} msgs={msgs} stage={statementRun ? stageOf(msgs) : -1} skills={skillMap} docs={docMap} pickable={pickable} composer={data} wfNames={Object.fromEntries(wfs.map((w) => [w.id, w.name]))} lead={s.personaId === 'alex'} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<PageLoading wide={false} chat />}><ChatPage params={params} /></Suspense>;
}
