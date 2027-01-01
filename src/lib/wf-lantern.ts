import { wfPath } from '@/lib/slugs';

type Link = { label: string; href: string };
export type WfLanternData = { head: string; happened: string; todo: Link[]; why: string; learn: Link[]; ask: string; dot: boolean };

/** The parts of a run the workflow page's Lantern reads. */
type LanternRun = { title: string; when: string; outcome: string; result: string; why: string; cat: string | null; chatId: string | null };
/** A statement a skill matched without a run, still waiting for her (`matchesWaiting`). */
type LanternAnswer = { title: string; result: string; chatId: string | null };

export type WfLanternInput = {
  workflow: { id: string; name: string };
  /** The viewer's recent runs of this workflow, newest first. */
  runs: LanternRun[];
  answers: LanternAnswer[];
  /** Open suggestions for this workflow (the Improve tab). */
  openSuggestions: number;
  /** The 07:30 input rule Tend suggests, when it isn't on yet. */
  suggestedRule: string | null;
  /** The first step with no skill, if any. */
  gap: { at: number; name: string } | null;
  /** The first step skill's page. */
  skillLink: Link | null;
  /** Done with Tend this period: [done, of]. */
  coverage: [number, number];
  period: string;
  /** Coverage says Tend already did this period's work before any run is kept here. */
  ranBefore: boolean;
};

/**
 * Lantern on a workflow page: what's stuck (from runs and suggestions, no model), what to do, and where to learn more.
 * What needs her now comes first: an open problem, then runs waiting for her, then a step with no skill. A run that needed
 * a fix and was learned from needs nothing. An open suggestion is offered on every branch, so "Nothing is stuck" never
 * hides a suggestion that waits for her.
 */
export function workflowLantern(i: WfLanternInput): WfLanternData {
  const { workflow: w, runs, answers, suggestedRule, gap, skillLink } = i;
  const issue = runs.find((r) => r.outcome === 'issue');
  const waits = runs.filter((r) => r.outcome === 'wait');
  const waitCount = waits.length + answers.length;
  const lastFix = runs.find((r) => r.outcome === 'fixed');
  // Seeded titles already carry the day ("Halden statement, Thursday"); runs made in the demo don't.
  const named = (r: LanternRun) => (r.when && !r.title.includes(',') ? `${r.title}, ${r.when}` : r.title);
  const n = i.openSuggestions;
  const review: Link[] = n ? [{ label: `Review ${n} suggestion${n > 1 ? 's' : ''}`, href: wfPath(w.id, '?tab=improve') }] : [];
  const waitingLine = n ? ` ${n === 1 ? '1 suggestion waits' : `${n} suggestions wait`} for your review.` : '';
  const fixTodo = [...(suggestedRule ? [{ label: 'Add the 07:30 input rule', href: wfPath(w.id, '?tab=settings') }] : []), { label: 'See the runs', href: wfPath(w.id, '?tab=runs') }, ...review];
  const learn = [{ label: 'Inputs and rules for this workflow', href: wfPath(w.id, '?tab=settings') }, ...(skillLink ? [skillLink] : [])];
  const ask = `/chat?workflow=${w.id}`;
  const repeat = 'Problems that repeat become rules or skill fixes. Each fix is re-tested on saved answers before it goes live.';

  if (issue) return {
    head: 'Something needs you here', dot: true,
    happened: `${named(issue)}: ${issue.why || issue.cat || 'a problem is still open'}`,
    todo: fixTodo, why: suggestedRule ?? repeat, learn, ask,
  };
  if (waitCount) return {
    head: waitCount > 1 ? `${waitCount} ${waits.length ? 'runs' : 'matches'} are waiting for you` : waits.length ? 'A run is waiting for you' : 'A match is waiting for you', dot: true,
    happened: waits.length
      ? `${named(waits[0])}. ${waits[0].result}.${[waits.length > 1 ? ` ${waits.length - 1} more in the runs.` : '', answers.length ? ` ${answers.length} more on Today.` : ''].join('')}`
      : `${answers[0].title}. ${answers[0].result}.${answers.length > 1 ? ` ${answers.length - 1} more on Today.` : ''}`,
    todo: [...(waits.length ? (waits[0].chatId ? [{ label: 'Open the chat', href: `/chat/${waits[0].chatId}` }] : []) : [{ label: answers[0].chatId ? 'Open the chat' : 'Review it on Today', href: answers[0].chatId ? `/chat/${answers[0].chatId}` : '/' }]), ...fixTodo],
    why: suggestedRule ?? 'Every run stops for your review at the end, and earlier when an input is missing or a rule holds it. Nothing goes out until you accept it.',
    learn, ask,
  };
  // A step with no skill (the corporate action before the fork, a workflow made from a procedure) stops every run there.
  // The flow offers the skill; Lantern must say so instead of "Run it now".
  if (gap) return {
    head: 'A step has no skill yet', dot: false,
    happened: `Step ${gap.at + 1}, ${gap.name}, has no skill yet, so a run would stop there and ask for one.${w.id === 'lic' ? ' Forking Match and explain cash breaks covers most of it.' : ''}${waitingLine}`,
    todo: [{ label: w.id === 'lic' ? 'Fork a skill for this step' : 'Create a skill for this step', href: `/skills/new${w.id === 'lic' ? '?fork=nda' : ''}` }, ...(runs.length ? [{ label: 'See the runs', href: wfPath(w.id, '?tab=runs') }] : []), ...review],
    why: 'Tend does a step only with a skill that says how: it doesn\u2019t guess at work it hasn\u2019t been taught. Runs with the new skill still stop for your review at the end.',
    learn, ask,
  };
  if (lastFix || suggestedRule) return {
    head: 'Nothing is stuck', dot: !!suggestedRule,
    happened: `No open problems.${lastFix ? ` The last run that needed a fix: ${named(lastFix)}. ${lastFix.why || ''}`.trimEnd() : ''}${waitingLine}`,
    todo: fixTodo, why: suggestedRule ?? repeat, learn, ask,
  };
  const [done, of] = i.coverage;
  const happened = runs.length
    ? `${w.name} ran ${runs.length === 1 ? 'once' : `${runs.length} times`} recently with no open problems. ${done} of ${of} done with Tend ${i.period}.`
    : i.ranBefore ? `${w.name} ran ${i.period} with no open problems: ${done} of ${of} done with Tend. Its runs show here from the next one.` : `${w.name} hasn\u2019t run yet. Its first run stops at the end for your review.`;
  return {
    head: runs.length || i.ranBefore ? 'Nothing is stuck' : 'Before the first run', dot: false,
    happened: happened + waitingLine,
    // Review the suggestion goes to the same tab as See what it learned, so it takes that button's place.
    todo: [{ label: 'Run it now', href: ask }, ...(review.length ? review : [{ label: 'See what it learned', href: wfPath(w.id, '?tab=improve') }])],
    why: 'Lantern opens by itself in a chat when a run stops or an input is missing. Here it explains the workflow as a whole.',
    learn, ask,
  };
}
