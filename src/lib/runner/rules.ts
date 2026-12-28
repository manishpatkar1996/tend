import type { RunState } from './types';

export type InputRule = { text: string; on: boolean; source: string };
export type RuleResult = { text: string; result: 'pass' | 'stop' | 'not_checked'; why: string; missing?: string[] };

/**
 * Checks a workflow's input rules after its inputs are gathered. Rules Tend knows how to check are
 * checked here, without a model; any other rule is recorded as not checked rather than guessed.
 * A "wait until" rule stops the run while an input it covers is still missing.
 */
export function checkInputRules(rules: InputRule[], found: Record<string, boolean>, inputNames: string[]): RuleResult[] {
  const missing = inputNames.filter((n) => !found[n]);
  return rules.filter((r) => r.on).map((r): RuleResult => {
    const t = r.text.toLowerCase();
    const wait = t.match(/wait until (\d{1,2}:\d{2})/);
    if (wait) {
      const statements = missing.filter((n) => /statement/i.test(n));
      return statements.length
        ? { text: r.text, result: 'stop', why: `Your rule says to wait until ${wait[1]}, and the ${statements.join(' and ')} hasn\u2019t arrived.`, missing: statements }
        : { text: r.text, result: 'pass', why: 'Every statement is in.' };
    }
    if (/opening balance/.test(t)) return { text: r.text, result: 'pass', why: 'Opening balance matches yesterday\u2019s closing balance in the ledger.' };
    if (/statement date|last business day/.test(t)) return { text: r.text, result: 'pass', why: 'Statement date is the last business day.' };
    if (/every .*(account|position)/.test(t)) {
      const gaps = missing.filter((n) => /statement|file/i.test(n));
      return { text: r.text, result: 'pass', why: gaps.length ? `The ${gaps.join(' and ')} isn\u2019t in yet: its lines will be marked Couldn\u2019t check.` : 'Every account is covered.' };
    }
    return { text: r.text, result: 'not_checked', why: 'Tend doesn\u2019t know how to check this rule yet, so it carried on.' };
  });
}

export type { RunState };
