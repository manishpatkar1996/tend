import { PageLoading } from '@/components/page-loading';
import { Suspense } from 'react';
import { requestDb, DAYS, getPersonaId } from '@/lib/session';
import { forkedBy, forkerName } from '@/lib/forked-by';
import { versionLabel, wentLive } from '@/lib/version-status';
import { helpedBy } from '@/lib/queries';
import { chatRepliesLine, feedbackNotYesLine, liveRuns, runStanding, skillAnswers } from '@/lib/stats';
import { skills, skillVersions, demoState, runs, keepers, runFeedback, events, chatMessages } from '@/db/schema';
import { eq, gte, inArray, isNotNull } from 'drizzle-orm';
import { AdoptionView, type LogRow, type LiveStats } from '@/components/adoption-client';

async function View({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const db = await requestDb();
  const [skillRows, versions, helped, [state]] = await Promise.all([db.select({ id: skills.id, name: skills.name }).from(skills), db.select().from(skillVersions), helpedBy(db, 'sarah'), db.select({ picks: demoState.picks }).from(demoState)]);
  // Core AI picks list skills by name: rows come back in update order, so a fix to one moved it to the end of the list.
  skillRows.sort((a, b) => a.name.localeCompare(b.name));
  const forker = skillRows.some((k) => k.id === 'license') ? await forkedBy(db) : null;
  const forkedName = forker ? forkerName(forker, await getPersonaId()) : null;
  const name = Object.fromEntries(skillRows.map((s) => [s.id, s.name]));
  // Changes learned this week carry a demo day as their label; the cash-break change is from earlier in the week (sample).
  const log: LogRow[] = versions
    .filter((v) => DAYS.includes(v.whenLabel ?? ''))
    .sort((a, b) => b.version - a.version)
    .map((v) => ({ skill: name[v.skillId], sid: v.skillId, v: v.version, change: v.change, source: v.source, undone: v.status === 'undone', note: wentLive(v.status) ? null : versionLabel(v.status) }))
    .concat([{ skill: 'Review aged breaks', sid: 'cashbreak', v: 5, change: 'Groups breaks by custodian', source: 'Learned from 4 people\u2019s edits', undone: false, note: null }]);
  // Live figures from this demo's own event log (everything else on the page is sample data).
  const [runRows, keeperRows, fbRows, evRows, answerRows] = await Promise.all([
    db.select({ id: runs.id, status: runs.status, state: runs.state }).from(runs).where(gte(runs.day, 0)),
    db.select({ runId: keepers.runId }).from(keepers).where(isNotNull(keepers.runId)),
    db.select({ answer: runFeedback.answer, cause: runFeedback.cause }).from(runFeedback),
    db.select({ type: events.type, data: events.data, runId: events.runId }).from(events).where(inArray(events.type, ['lantern_open', 'lantern_action', 'lantern_feedback', 'lantern_resolved', 'chat_reply'])),
    // Answers a single skill gave (On its own's matches, position files, drafts): not runs, so counted on their own.
    db.select({ payload: chatMessages.payload }).from(chatMessages).where(eq(chatMessages.kind, 'canned')),
  ]);
  const counted = liveRuns(runRows, keeperRows.map((k) => k.runId));
  const ev = (type: string) => evRows.filter((e) => e.type === type);
  const opens: Record<string, number> = {};
  const topics: Record<string, number> = {};
  const byHand: Record<string, number> = {};
  for (const e of ev('lantern_open')) {
    const tr = String(e.data.trigger ?? 'asked');
    opens[tr] = (opens[tr] ?? 0) + 1;
    if (tr === 'how_to' && e.data.topic) topics[String(e.data.topic)] = (topics[String(e.data.topic)] ?? 0) + 1;
    // Opened by hand: what was on screen (the statement's questions, an answer, a run), or "none" for opens saved before topics were.
    if (tr === 'asked') { const k = String(e.data.topic ?? 'none'); byHand[k] = (byHand[k] ?? 0) + 1; }
  }
  // "Did this help?" on how-to answers, by topic.
  const topicHelp: Record<string, { yes: number; no: number }> = {};
  for (const e of ev('lantern_feedback')) {
    if (e.data.trigger !== 'how_to' || !e.data.topic) continue;
    const h = (topicHelp[String(e.data.topic)] ??= { yes: 0, no: 0 });
    if (e.data.helpful === true) h.yes++; else h.no++;
  }
  // A stuck run Lantern opened for that hasn't been reviewed yet isn't a miss: it's still open.
  const stuckRuns = new Set(ev('lantern_open').filter((e) => ['missing_input', 'stopped_input'].includes(String(e.data.trigger))).map((e) => e.runId));
  const stillOpen = runRows.filter((r) => stuckRuns.has(r.id) && runStanding(r.status, r.state) !== 'reviewed').length;
  const replies = ev('chat_reply');
  const live: LiveStats = {
    runs: counted.runs,
    reviewed: counted.reviewed,
    accepted: counted.accepted,
    waitingReview: counted.waitingReview,
    stopped: counted.stopped,
    answers: skillAnswers(answerRows.map((a) => a.payload)),
    feedback: { yes: fbRows.filter((f) => f.answer === 'yes').length, total: fbRows.length, notYes: feedbackNotYesLine(fbRows) },
    lantern: {
      opens, topics, topicHelp, byHand,
      actions: ev('lantern_action').reduce<Record<string, number>>((m, e) => ({ ...m, [String(e.data.action)]: (m[String(e.data.action)] ?? 0) + 1 }), {}),
      helpful: ev('lantern_feedback').filter((e) => e.data.helpful === true).length,
      notHelpful: ev('lantern_feedback').filter((e) => e.data.helpful === false).length,
      resolved: ev('lantern_resolved').length,
      stuck: (opens.missing_input ?? 0) + (opens.stopped_input ?? 0),
      stillOpen,
    },
    replies: replies.length,
    repliesLine: chatRepliesLine(replies.map((e) => e.data)),
  };
  return <AdoptionView initialTab={tab} log={log} helped={helped} skills={skillRows} picks={state?.picks ?? {}} live={live} forkedName={forkedName} />;
}

export default function Page(props: { searchParams: Promise<{ tab?: string }> }) {
  return <Suspense fallback={<PageLoading title="Adoption" />}><View searchParams={props.searchParams} /></Suspense>;
}
