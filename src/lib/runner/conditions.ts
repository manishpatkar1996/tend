// "Only when" conditions on workflow steps. Known ones are decided in code; anything else is asked of a
// model as yes or no (logged), or runs by default when no model is wired in.
import type { Finding, RunState } from './types';

export type ConditionResult = { run: boolean; how: 'code' | 'model' | 'default'; rule?: string };

const notFine = (f: Finding) => (f.editedTo ?? f.status) !== 'fine';

export function knownCondition(whenText: string, state: RunState): ConditionResult | null {
  const t = whenText.toLowerCase();
  const findings = state.findings ?? [];
  if (/amber or red|something (is )?not fine|anything (is )?not fine|break is open|not (all )?matched|needs confirming/.test(t)) {
    return { run: findings.some(notFine), how: 'code', rule: 'a break is not matched' };
  }
  if (/(bank details?|settlement instructions?) (have )?changed|changed (bank details?|settlement instructions?)/.test(t)) {
    return { run: findings.some((f) => /bank|ssi/i.test(f.check) && notFine(f)), how: 'code', rule: 'settlement instructions changed' };
  }
  const over = /amount is over \$?([\d,]+)/.exec(t);
  if (over) {
    const n = Number(over[1].replace(/,/g, ''));
    return { run: (state.amount ?? 0) > n, how: 'code', rule: `amount over ${n}` };
  }
  return null;
}
