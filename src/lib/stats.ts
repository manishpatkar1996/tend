// Numbers for Home (Your progress) and the Workflows page. Pure functions. Sample figures are made up; the parts that move come from this week's runs.

export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu'];

/** What a person did this week, from the runs table. */
export type Week = {
  /** Daily cash breaks runs this week (not the corporate action). */
  statementRuns: number;
  /** Single-skill runs this week, by skill id. */
  skillRuns: Record<string, number>;
};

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
  const extra = w.firstSkill ? week.skillRuns[w.firstSkill] || 0 : 0;
  return [Math.min(c0[1], c0[0] + extra), c0[1]];
}

export type Health = { cls: 'bad' | 'ok' | 'none'; label: string };
export function health(outcomes: (string | null)[]): Health {
  const open = outcomes.filter((o) => o === 'issue').length;
  if (open) return { cls: 'bad', label: `${open} problem${open > 1 ? 's' : ''} to look at` };
  if (outcomes.length) return { cls: 'ok', label: 'Running well' };
  return { cls: 'none', label: 'No runs yet' };
}

/** Hours back for 13 other operations analysts this week (made up). */
export const PEERS = [0.8, 1.2, 1.9, 2.4, 2.8, 3.0, 3.1, 3.3, 3.9, 4.4, 5.0, 5.6, 6.8];
export const PEER_MEDIAN = 3.1;
export const PEER_MAX = 7.5;

export type Impact = {
  hours: number;
  lastWeek: number;
  days: number[];
  done: number;
  total: number;
  used: number;
  toolkitSize: number;
  streak: number;
  helped: number;
  ahead: number;
  rows: [string, number, number, string][];
  nextSkill: string | null;
};

export function impact(o: {
  persona: string;
  day: number;
  toolkit: string[];
  autoRun: boolean;
  week: Week;
  /** Colleagues helped by this person's accepted skill fixes. */
  helped: number;
  workflows: { id: string; name: string; perWeek: number; coverage: [number, number] | null; firstSkill: string | null }[];
}): Impact {
  const sarah = o.persona === 'sarah';
  const others = Object.values(o.week.skillRuns).reduce((a, b) => a + b, 0);
  const runs = o.week.statementRuns;
  const hours = sarah ? +(2.9 + 0.5 * runs + 0.3 * others + 0.3 * o.day).toFixed(1) : 4.8;
  const status = (id: string) => skillStatus(id, { toolkit: o.toolkit, autoRun: o.autoRun, week: o.week })[1];
  const used = sarah ? o.toolkit.filter((id) => ['used', 'auto'].includes(status(id))).length : 4;
  const earlier = [1.1, 0.9, 1.4];
  const days = sarah
    ? [1.1, 0.9, 1.4, 1.2].slice(0, o.day + 1).map((x, i) => (i === o.day ? Math.max(0.4, +(hours - earlier.slice(0, o.day).reduce((a, b) => a + b, 0)).toFixed(1)) : x))
    : [1.4, 1.1, 1.3, 1.0];
  const rows: [string, number, number, string][] = sarah
    ? o.workflows.filter((w) => w.perWeek).map((w) => {
        const c = coverage(w, o.week);
        return [w.name, c[0], c[1], (w.id === 'nda' ? 0.18 * c[0] : 0.4 * c[0]).toFixed(1)];
      })
    : [['Daily cash breaks', 15, 18, '3.1'], ['Position breaks', 2, 4, '0.9']];
  return {
    hours,
    lastWeek: sarah ? 2.6 : 3.9,
    days,
    done: sarah ? 14 + runs + others : 21,
    total: sarah ? 37 : 30,
    used,
    toolkitSize: sarah ? o.toolkit.length : 4,
    streak: 3 + o.day + 1,
    helped: sarah ? o.helped : 1,
    ahead: PEERS.filter((x) => x < hours).length,
    rows,
    nextSkill: sarah ? o.toolkit.find((id) => status(id) === 'new') ?? null : null,
  };
}

/** Bar height in pixels for a day's hours (0 means the day hasn't happened yet). */
export function barHeight(h: number | undefined) {
  return h ? Math.min(46, Math.round((h / 3) * 46) + 4) : 4;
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

/** "1 run", "2 runs". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
