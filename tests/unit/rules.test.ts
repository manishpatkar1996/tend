import { describe, it, expect } from 'vitest';
import { checkInputRules } from '@/lib/runner/rules';

const inputs = ['The statement', 'Cash ledger', 'EUR statement', 'Settlement instruction list'];
const all = Object.fromEntries(inputs.map((n) => [n, true]));

describe('input rules', () => {
  it('a wait-until rule stops the run while a statement is missing', () => {
    const r = checkInputRules([{ text: 'Wait until 07:30 for every account\u2019s statement', on: true, source: 'Lantern' }], { ...all, 'EUR statement': false }, inputs);
    expect(r[0].result).toBe('stop');
    expect(r[0].missing).toEqual(['EUR statement']);
    expect(r[0].why).toContain('07:30');
  });
  it('passes once the statement is in, and skips rules that are off', () => {
    expect(checkInputRules([{ text: 'Wait until 07:30', on: true, source: 'x' }], all, inputs)[0].result).toBe('pass');
    expect(checkInputRules([{ text: 'Wait until 07:30', on: false, source: 'x' }], {}, inputs)).toEqual([]);
  });
  it('the seeded rules pass, and a missing statement is noted rather than stopping', () => {
    const r = checkInputRules([
      { text: 'Opening balance equals yesterday\u2019s closing balance in the ledger', on: true, source: 'x' },
      { text: 'Every Fund A cash account is on a statement', on: true, source: 'x' },
    ], { ...all, 'EUR statement': false }, inputs);
    expect(r.map((x) => x.result)).toEqual(['pass', 'pass']);
    expect(r[1].why).toContain('EUR statement');
  });
  it('a rule Tend cannot check is recorded as not checked, never guessed', () => {
    expect(checkInputRules([{ text: 'The custodian signed the file', on: true, source: 'x' }], all, inputs)[0].result).toBe('not_checked');
  });
});
