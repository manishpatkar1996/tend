// The twin's Activity tab: what it did this week, newest first. Built from real runs and overnight runs, then the seeded week.
export type ActivityRow = [string, string, string, string]; // day, time, what, where

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu'];

export type ActivityRun = { day: number | null; startedAt: Date; title: string; workflow: string | null; status: string; auto: boolean };
export type ActivityNight = { day: number; startedAt: Date; suggestions: number };

/** Clock time in the firm's office (New York), so times read the same wherever the demo is shown. */
export function clock(d: Date) {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/New_York' }).format(d);
}

export function runActivity(r: ActivityRun): string {
  const base = r.auto ? `Matched ${r.title} on its own` : r.workflow ? `Ran ${r.workflow} on ${r.title}` : `Worked on ${r.title}`;
  if (r.status === 'needs_input') return `${base}. Waiting for an input from you`;
  if (r.status === 'failed') return `${base}. It didn\u2019t finish`;
  if (r.status === 'waiting') return `${base}. Waiting for your review`;
  return base;
}

export function buildActivity(o: { runs: ActivityRun[]; nights: ActivityNight[]; treasury: boolean; seeded: ActivityRow[] }): ActivityRow[] {
  type Item = { day: number; at: number; row: ActivityRow };
  const items: Item[] = [];
  for (const r of o.runs) {
    if (r.day == null || r.day < 0) continue; // run history from before the demo week
    items.push({ day: r.day, at: r.startedAt.getTime(), row: [DAY_SHORT[r.day] ?? '', clock(r.startedAt), runActivity(r), 'Tend'] });
  }
  for (const n of o.nights) {
    const what = n.suggestions ? `Learned from the day: ${n.suggestions} suggestion${n.suggestions > 1 ? 's' : ''} for you in What Tend learned` : 'Learned from the day: nothing to change for you';
    // A night belongs to the evening of the day it read; it sorts after that day's work.
    items.push({ day: n.day + 0.5, at: n.startedAt.getTime(), row: [DAY_SHORT[n.day] ?? '', 'Night', what, 'Tend'] });
  }
  items.sort((a, b) => b.day - a.day || b.at - a.at);
  return [
    ...(o.treasury ? [['Wed', '06:58', 'Opened a ticket for Treasury: Halden instruction change', 'ServiceNow'] as ActivityRow] : []),
    ...items.map((x) => x.row),
    ...o.seeded,
  ];
}
