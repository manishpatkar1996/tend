import type { RunState, Finding } from './runner/types';

/** How a run reads on the workflow page: seeded history carries this; this week's runs are summarised from their state. */
export type RunView = { outcome: 'good' | 'fixed' | 'issue' | 'wait'; result: string; why: string; cat: string | null; steps: string[]; inputs: [number, number, string?] | null };

const LABEL: Record<string, string> = { fine: 'matched', amber: 'explained', red: 'open', escalate: 'escalate', couldnt: 'couldn\u2019t check' };
const lines = (n: number) => `${n} line${n === 1 ? '' : 's'}`;

/** "9 matched, 2 explained, 1 open": what the skill found, or with `after` where the lines ended up once the person changed them (zero counts left out, apart from matched). */
export function findingCounts(findings: Finding[], after = false) {
  const n = (s: string) => findings.filter((f) => (after ? (f.editedTo ?? f.status) : f.status) === s).length;
  return [`${n('fine')} matched`, ...(['amber', 'red', 'escalate', 'couldnt'] as const).filter((s) => n(s)).map((s) => `${n(s)} ${s === 'escalate' ? 'to escalate' : s === 'couldnt' ? 'not checked' : LABEL[s]}`)].join(', ');
}

/**
 * Summarise a run of this week from what the runner saved, so the workflow page tells the truth about it: a run
 * Sarah has already reviewed no longer says "Waiting for your review", and one she corrected says "Needed a fix".
 * `owner` is the workflow owner's first name when the viewer runs a colleague's workflow, so a held run names whose rule holds it.
 */
export function summariseRun(run: { status: string; state: unknown }, inputCount: number, owner?: string | null): RunView {
  const st = (run.state ?? {}) as RunState;
  const findings = st.findings ?? [];
  const edited = findings.filter((f) => f.editedTo && f.editedTo !== f.status);
  const flagged = findings.filter((f) => f.flag);
  const reviewing = run.status === 'waiting' && st.waitingFor?.kind === 'review';
  const reviewed = findings.length > 0 && !reviewing && (run.status === 'done' || run.status === 'waiting' || run.status === 'running');
  // The result line is where the lines ended up; the steps keep what the skill first said, as the seeded history does.
  const counts = findings.length ? findingCounts(findings, reviewed) : '';

  // Inputs, as the seeded history shows them.
  let inputs: RunView['inputs'] = null;
  const steps: string[] = [];
  if (st.inputs) {
    const missing = [...(st.missingRequired ?? []), ...(st.missingOptional ?? [])];
    const total = Math.max(inputCount, Object.keys(st.inputs).length);
    inputs = [total - missing.length, total, ...(missing.length ? [`Missing: ${missing.join(', ')}`] : [])] as RunView['inputs'];
    steps.push(missing.length ? `Inputs: ${missing.join(', ')} missing` : `Inputs: all ${total} found`);
  }
  if (findings.length) { const found = findingCounts(findings); steps.push(found.charAt(0).toUpperCase() + found.slice(1)); }
  if (reviewing) steps.push('Waiting for your review');
  if (reviewed) {
    if (edited.length) steps.push(`You changed ${lines(edited.length)}`);
    if (flagged.length) steps.push(`You flagged ${lines(flagged.length)}`);
    if (!edited.length && !flagged.length) steps.push('You accepted with no changes');
  }
  const draftWaiting = run.status === 'waiting' && st.waitingFor?.kind === 'ok';
  if (st.draft) steps.push(draftWaiting ? 'Draft written, waiting for your OK' : 'Draft approved by you. Tend never sends it');

  // What happened, in a line.
  const changes = [
    ...edited.map((f) => `You changed \u201c${f.name ?? f.check}\u201d${f.line != null ? ` (line ${f.line})` : ''} from ${LABEL[f.status]} to ${LABEL[f.editedTo!]}.`),
    ...flagged.map((f) => `You flagged \u201c${f.name ?? f.check}\u201d${f.line != null ? ` (line ${f.line})` : ''}: ${f.flag!.charAt(0).toLowerCase() + f.flag!.slice(1)}.`),
  ];
  const why = changes.length ? changes.join(' ') : reviewed ? 'Accepted with no changes.' : '';
  const cat = changes.length ? 'Your correction' : null;

  if (run.status === 'failed') return { outcome: 'issue', result: 'A step failed', why: why || 'A step failed. Open the chat to see which one and run it again.', cat: cat ?? 'Step failed', steps, inputs };
  if (run.status === 'needs_input') {
    const what = st.needs?.kind === 'skill' ? `Stopped: ${st.needs.step} has no skill yet` : st.needs?.kind === 'inputs' && st.needs.missing.length ? (st.needs.rule ? `Held by ${owner ? `${owner}\u2019s` : 'your'} input rule until the ${st.needs.missing.join(' and ')} ${st.needs.missing.length > 1 ? 'arrive' : 'arrives'}` : `Stopped and asked for the ${st.needs.missing.join(', ')}`) : 'Stopped and asked for an input';
    return { outcome: 'wait', result: what, why, cat, steps, inputs };
  }
  if (reviewing) return { outcome: 'wait', result: counts ? `Waiting for your review. ${counts}` : 'Waiting for your review', why, cat, steps, inputs };
  if (draftWaiting) return { outcome: edited.length || flagged.length ? 'fixed' : 'wait', result: `${counts ? `Reviewed: ${counts}. ` : ''}${st.draft ? 'The draft waits for your OK' : `${st.waitingFor!.step} waits for your OK`}`, why, cat, steps, inputs };
  if (run.status === 'running') return { outcome: 'wait', result: 'In progress', why, cat, steps, inputs };
  return { outcome: edited.length || flagged.length ? 'fixed' : 'good', result: counts || 'Finished', why, cat, steps, inputs };
}
