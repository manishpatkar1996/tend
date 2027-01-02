// Numbers for Home (Your progress) and the Workflows page. Pure functions. Sample figures are made up; the parts that move come from this week's runs.

export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu'];

/** What a person did this week, from the runs table and the single skills' answers she accepted. */
export type Week = {
  /** Daily cash breaks runs reviewed this week (not the corporate action). */
  statementRuns: number;
  /** Single-skill runs this week, by skill id. */
  skillRuns: Record<string, number>;
  /** Reviewed runs of other workflows this week, by workflow id (the Larch split matched in Corporate action breaks). */
  workflowRuns?: Record<string, number>;
};

/**
 * This week's work with Tend. Runs count as before; a single skill's answer (the `canned` card: the position file,
 * Priya's question, a match Tend made on its own) counts once she accepts it, under its skill, and a match of a cash
 * statement counts as a statement run. They aren't runs, so until run 79 accepting one moved nothing on Home.
 */
export function countWeek(rows: { workflowId: string | null; skillId: string | null; documentId: string | null }[], answers: Record<string, unknown>[] = []): Week {
  const skillRuns: Record<string, number> = {};
  const workflowRuns: Record<string, number> = {};
  for (const r of rows) {
    if (!r.workflowId && r.skillId) skillRuns[r.skillId] = (skillRuns[r.skillId] || 0) + 1;
    // Daily cash breaks counts as statementRuns; any other workflow run with Tend (the Larch split) counts toward its own coverage.
    else if (r.workflowId && r.workflowId !== 'nda') workflowRuns[r.workflowId] = (workflowRuns[r.workflowId] || 0) + 1;
  }
  let statementRuns = rows.filter((r) => r.workflowId === 'nda' && r.documentId !== 'license').length;
  for (const a of answers) {
    if (a.ok !== true || typeof a.skillId !== 'string') continue;
    if (a.skillId === 'nda') statementRuns++;
    else skillRuns[a.skillId] = (skillRuns[a.skillId] || 0) + 1;
  }
  return { statementRuns, skillRuns, workflowRuns };
}

/**
 * The runs that count as work done with Tend: someone reviewed them (each Accept, change or flag leaves a signal).
 * A run started and left on its questions, or stopped before a result, did nothing yet; until run 106 trying the
 * statement from setup and leaving it raised "minutes with Tend today" and the workflow's ring with nothing matched.
 * Single skills' answers count the same way, on Accept (`countWeek`).
 */
export function reviewedRuns<R extends { id: number }>(rows: R[], sigs: { runId: number | null; type: string }[]): R[] {
  const decided = new Set(sigs.filter((s) => s.type === 'accept' || s.type === 'edit' || s.type === 'flag').map((s) => s.runId));
  return rows.filter((r) => decided.has(r.id));
}

export type SkillStatusKind = 'auto' | 'out' | 'new' | 'used';

// Runs earlier in the week, before the demo starts (from the prototype).
const BASE_RUNS: Record<string, number> = { reply: 3, summarize: 4, email: 5, notes: 2, clause: 0, markup: 0, accrual: 0, license: 0 };

export function skillStatus(id: string, o: { toolkit: string[]; autoRun: boolean; week: Week }): [string, SkillStatusKind] {
  if (id === 'nda' && o.autoRun) return ['On its own', 'auto'];
  if (!o.toolkit.includes(id) && id !== 'license') return ['Not in your toolkit yet', 'out'];
  const runs = id === 'nda' ? 2 + o.week.statementRuns : (BASE_RUNS[id] || 0) + (o.week.skillRuns[id] || 0);
  if (!runs) return ['Not tried yet', 'new'];
  return [`Used ${runs} time${runs > 1 ? 's' : ''} this week`, 'used'];
}

/** How much of a workflow's work was done with Tend: [done, total]. */
export function coverage(w: { id: string; perWeek: number; coverage: [number, number] | null; firstSkill: string | null }, week: Week): [number, number] {
  if (w.id === 'nda') return [Math.min(10, 6 + week.statementRuns), 10];
  const c0 = w.coverage || [0, w.perWeek || 1];
  const extra = (w.firstSkill ? week.skillRuns[w.firstSkill] || 0 : 0) + (week.workflowRuns?.[w.id] || 0);
  return [Math.min(c0[1], c0[0] + extra), c0[1]];
}

export type Health = { cls: 'bad' | 'ok' | 'none'; label: string };
export function health(outcomes: (string | null)[]): Health {
  const open = outcomes.filter((o) => o === 'issue').length;
  if (open) return { cls: 'bad', label: `${open} problem${open > 1 ? 's' : ''} to look at` };
  if (outcomes.length) return { cls: 'ok', label: 'Running well' };
  return { cls: 'none', label: 'No runs yet' };
}

/**
 * Whether Tend has a skill for a task today: its own skill exists, or its workflow's first skill does.
 * A workflow whose skill isn't made yet (Corporate action breaks before Sarah forks one) has none.
 * `firstSkill` returns undefined for a workflow it doesn't know; those keep the benefit of the doubt.
 */
export function taskHasSkill(task: { skillId: string | null; workflowId: string | null }, skills: Set<string>, firstSkill: (workflowId: string) => string | null | undefined): boolean {
  if (task.skillId) return skills.has(task.skillId);
  if (!task.workflowId) return false;
  const first = firstSkill(task.workflowId);
  return first === undefined ? true : !!first && skills.has(first);
}

/** The four numbers on Home that move with adoption (spec section 12). Private to the person. */
export type Progress = { minutes: number; usual: number; inUse: number; workflows: number; fixes: number; percentile: number | null };

/** Skill fixes a person accepted. The night job archives yesterday's settled suggestions, so an archived one counts if it was applied (not rejected or undone). */
export function acceptedFixes(props: { kind: string; status: string; result?: string | null }[]): number {
  return props.filter((p) => p.kind === 'skill_change' && (p.status === 'accepted' || (p.status === 'archived' && !!p.result?.startsWith('Applied')))).length;
}

export function progress(o: { persona: string; day: number; week: Week; workflows: { id: string; perWeek: number; coverage: [number, number] | null; firstSkill: string | null }[]; fixes: number }): Progress {
  const sarah = o.persona === 'sarah';
  const others = Object.values(o.week.skillRuns).reduce((a, b) => a + b, 0);
  const minutes = sarah ? 14 + 6 * o.week.statementRuns + 3 * others + 4 * o.day : 31;
  const usual = sarah ? 24 : 28;
  const inUse = o.workflows.filter((w) => coverage(w, o.week)[0] > 0).length;
  // Shown only in the top half of Operations; below that, nothing (her own trend shows instead).
  const percentile = minutes >= 40 ? 10 : minutes >= 30 ? 25 : minutes >= usual ? 40 : null;
  return { minutes, usual, inUse, workflows: o.workflows.length, fixes: o.fixes, percentile };
}

/**
 * A rate for the Adoption page, following its own rule: show the denominator, and no percentage on a handful.
 * Under 5 it reads "1 of 1"; from 5 it reads "80%" and `of` carries "4 of 5" for the label. Nothing to count: a dash.
 */
export function share(n: number, total: number): { big: string; of: string } {
  if (!total) return { big: '\u2014', of: '' };
  if (total < 5) return { big: `${n} of ${total}`, of: '' };
  return { big: `${Math.round((n / total) * 100)}%`, of: `${n} of ${total}` };
}

/** Where a run stands for Adoption's live numbers. A run still waiting for its review, or stopped before a result,
 *  hasn't been accepted or turned down yet, so it stays out of the accept rate's denominator. */
export type RunStanding = 'reviewed' | 'waiting_review' | 'stopped';
export function runStanding(status: string, state: { waitingFor?: { kind: string } } | null): RunStanding {
  if (status === 'needs_input') return 'stopped';
  if (status === 'running' || (status === 'waiting' && state?.waitingFor?.kind === 'review')) return 'waiting_review';
  return 'reviewed';
}

/** Live runs for Adoption: how many, how many were reviewed and accepted, and how many are still open. */
export function liveRuns(rows: { id: number; status: string; state: { waitingFor?: { kind: string } } | null }[], keptRunIds: (number | null)[]) {
  const kept = new Set(keptRunIds);
  // A run that failed before anyone reviewed it stopped before a result; one that failed after Accept was reviewed.
  const standing = (r: (typeof rows)[number]): RunStanding => (r.status === 'failed' && !kept.has(r.id) ? 'stopped' : runStanding(r.status, r.state));
  const by = (k: RunStanding) => rows.filter((r) => standing(r) === k);
  const reviewed = by('reviewed');
  return { runs: rows.length, reviewed: reviewed.length, accepted: reviewed.filter((r) => kept.has(r.id)).length, waitingReview: by('waiting_review').length, stopped: by('stopped').length };
}

/**
 * Answers a single skill gave in a chat (the `canned` card: a match Tend made on its own, a statement matched by hand,
 * a position file, a draft). They aren't runs, so `liveRuns` never sees them. Accept sets `ok`, Not right sets `wrong`;
 * anything else is still waiting for an answer and stays out of the accept rate.
 */
export function skillAnswers(payloads: Record<string, unknown>[]) {
  const accepted = payloads.filter((p) => p.ok === true).length;
  const notRight = payloads.filter((p) => p.ok !== true && p.wrong === true).length;
  return { accepted, notRight, decided: accepted + notRight, waiting: payloads.length - accepted - notRight };
}

/** The question the feedback bar under a finished run asks (the chat's `Feedback`), quoted by Adoption. */
export const RUN_FEEDBACK_QUESTION = 'Did this run do what you needed?';

/** The reason each Partly or No answer was given (`runFeedback.cause`), in the words of the bar's reason buttons. */
const FEEDBACK_CAUSE: Record<string, string> = { wrong_answer: 'wrong answer', missing_input: 'missing input', slow: 'too slow', wrong_skill: 'wrong skill', other: 'other' };

/**
 * What the answers that weren't Yes said, for Adoption's live feedback figure: "1 said Partly. Why: wrong answer (1)".
 * Empty when every answer was Yes. The reasons add up to the Partly and No answers (one cause each, most first).
 */
export function feedbackNotYesLine(rows: { answer: string; cause: string | null }[]) {
  const notYes = rows.filter((r) => r.answer !== 'yes');
  if (!notYes.length) return '';
  const partly = notYes.filter((r) => r.answer === 'partly').length;
  const no = notYes.length - partly;
  const said = [partly ? `${partly} said Partly` : '', no ? `${no} said No` : ''].filter(Boolean).join(', ');
  const causes: Record<string, number> = {};
  for (const r of notYes) { const k = FEEDBACK_CAUSE[r.cause ?? 'other'] ?? 'other'; causes[k] = (causes[k] ?? 0) + 1; }
  const why = Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`).join(', ');
  return `${said}. Why: ${why}`;
}

/** "1 run", "2 runs". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * What Adoption's live chat figure says under its count: "chat answers", then the share of input read from cache,
 * counted only over replies that reported a cache figure. Mock replies (and any reply whose provider gave no cache
 * detail) report none, so the line says nothing about caching rather than "0% read from cache" (until run 104 it did).
 */
export function chatRepliesLine(rows: { inputTokens?: unknown; cacheRead?: unknown }[]) {
  const label = rows.length === 1 ? 'chat answer' : 'chat answers';
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const measured = rows.filter((r) => num(r.cacheRead) !== null && num(r.inputTokens));
  if (!measured.length) return label;
  const read = measured.reduce((n, r) => n + num(r.cacheRead)!, 0);
  const input = measured.reduce((n, r) => n + num(r.inputTokens)!, 0);
  const pct = `${Math.round((read / input) * 100)}% of input read from cache`;
  return measured.length === rows.length ? `${label}, ${pct}` : `${label}; ${pct} in the ${measured.length} that reported it`;
}

/** What Lantern's opens add up to on Adoption: stuck runs and how-to questions, then any opened by hand, so the parts sum to the total. */
export function lanternOpensLine(opens: Record<string, number>) {
  const stuck = (opens.missing_input ?? 0) + (opens.stopped_input ?? 0);
  const parts = [plural(stuck, 'stuck run'), plural(opens.how_to ?? 0, 'how-to question')];
  if (opens.asked) parts.push(`${opens.asked} opened by hand`);
  return parts.join(', ');
}

/** What Lantern was opened beside, by hand (the topic saved on each open), so Alex sees where people reach for help. */
const BY_HAND: [string, string][] = [
  ['form', 'on the statement\u2019s questions'],
  ['answer', 'on a single skill\u2019s answer'],
  ['run_state', 'on a run\u2019s review'],
  ['stuck', 'on a stuck run'],
  ['notice', 'on a corporate action notice'],
  ['general', 'with nothing running'],
  ['workflow', 'on a workflow page'],
];
/** "2 on the statement's questions, 1 on a single skill's answer": the parts add up to the opens by hand. */
export function lanternByHandNote(topics: Record<string, number>) {
  const known = new Set(BY_HAND.map(([k]) => k));
  const parts: [number, string][] = BY_HAND.map(([k, words]) => [topics[k] ?? 0, words]);
  const other = Object.entries(topics).filter(([k]) => !known.has(k)).reduce((n, [, v]) => n + v, 0);
  if (other) parts.push([other, 'not recorded']);
  return parts.filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]).map(([n, words]) => `${n} ${words}`).join(', ');
}

/** What people did from Lantern, by kind, as counted ("1 skill forked, 1 match run"). Both draft actions are queries. */
const LANTERN_ACTION: [string[], string, string][] = [
  [['query', 'draft'], 'query drafted', 'queries drafted'],
  [['rule'], 'rule added', 'rules added'],
  [['fork'], 'skill forked', 'skills forked'],
  [['match'], 'match run', 'matches run'],
  [['ask'], 'question asked', 'questions asked'],
];
export function lanternActionsLine(actions: Record<string, number>) {
  const parts = LANTERN_ACTION.map(([keys, one, many]) => [keys.reduce((n, k) => n + (actions[k] ?? 0), 0), one, many] as const).filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many));
  return parts.length ? parts.join(', ') : 'None yet. Drafts, rules, forks and questions from Lantern count here';
}

/** Lantern's how-to topics, named by what the person asked (the ids come from `howTo` in `src/lib/chat/service.ts`). */
const HOW_TO_TOPIC: Record<string, string> = {
  checks: 'How Tend decides',
  improve: 'Correcting a result',
  rules: 'Input rules',
  undo: 'Undoing a fix',
  autonomy: 'Running on its own',
  memory: 'What Tend remembers',
  access: 'Connecting a system',
  share: 'Sharing a skill',
  create: 'Setting up new work',
  run: 'Running work',
};
export const howToTopicLabel = (id: string) => HOW_TO_TOPIC[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

/** Adoption's How-to topics: how often each was asked, most first, and how often its answer helped, so a topic that helps under half the time can be found. */
export function howToTopicRows(topics: Record<string, number>, help: Record<string, { yes: number; no: number }>) {
  return Object.entries(topics)
    .sort((a, b) => b[1] - a[1])
    .map(([id, v]) => {
      const h = help[id] ?? { yes: 0, no: 0 };
      const s = share(h.yes, h.yes + h.no);
      return { label: howToTopicLabel(id), v, note: h.yes + h.no ? `Helped ${s.of ? `${s.big} (${s.of})` : s.big}` : 'No answers to \u201cDid this help?\u201d yet' };
    });
}
