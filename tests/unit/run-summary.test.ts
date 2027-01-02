import { describe, it, expect } from 'vitest';
import { summariseRun, findingCounts } from '@/lib/run-summary';
import { progressNote } from '@/lib/queries';
import type { Finding } from '@/lib/runner/types';

const f = (check: string, status: Finding['status'], extra: Partial<Finding> = {}): Finding => ({ check, name: check, status, note: '', line: null, quote: null, ...extra });
const findings = [f('a', 'fine'), f('b', 'fine'), f('fx', 'amber', { name: 'FX fee', line: 7 }), f('ssi', 'red', { name: 'Settlement instructions', line: 9 })];
const inputs = { 'The statement': true, 'Cash ledger': true, 'EUR statement': true, 'Settlement instruction list': true };

describe('findingCounts', () => {
  it('counts what the skill found and leaves out zeros other than matched', () => {
    expect(findingCounts(findings)).toBe('2 matched, 1 explained, 1 open');
    expect(findingCounts([f('a', 'fine')])).toBe('1 matched');
  });
});

describe('summariseRun', () => {
  it('a run waiting for review says so, with what it found', () => {
    const v = summariseRun({ status: 'waiting', state: { inputs, findings, waitingFor: { position: 2, kind: 'review', step: 'Review and accept' } } }, 4);
    expect(v.outcome).toBe('wait');
    expect(v.result).toBe('Waiting for your review. 2 matched, 1 explained, 1 open');
    expect(v.steps).toEqual(['Inputs: all 4 found', '2 matched, 1 explained, 1 open', 'Waiting for your review']);
  });

  it('a reviewed run with a draft waiting no longer says it waits for review', () => {
    const v = summariseRun({ status: 'waiting', state: { inputs, findings, draft: { to: 'x', subject: 's', body: 'b' }, waitingFor: { position: 3, kind: 'ok', step: 'Draft custodian queries' } } }, 4);
    expect(v.result).toBe('Reviewed: 2 matched, 1 explained, 1 open. The draft waits for your OK');
    expect(v.result).not.toMatch(/Waiting for your review/);
    expect(v.steps).toContain('You accepted with no changes');
    expect(v.why).toBe('Accepted with no changes.');
  });

  it('a run Sarah corrected needed a fix, and says what she changed', () => {
    const edited = [f('a', 'fine'), f('fx', 'amber', { name: 'FX fee', line: 7, editedTo: 'red' }), f('ssi', 'fine', { name: 'Settlement instructions', line: 9, flag: 'Should have escalated' })];
    const v = summariseRun({ status: 'done', state: { inputs, findings: edited } }, 4);
    expect(v.outcome).toBe('fixed');
    expect(v.cat).toBe('Your correction');
    expect(v.result).toBe('2 matched, 1 open');
    expect(v.why).toBe('You changed \u201cFX fee\u201d (line 7) from explained to open. You flagged \u201cSettlement instructions\u201d (line 9): should have escalated.');
    expect(v.steps).toEqual(['Inputs: all 4 found', '2 matched, 1 explained', 'You changed 1 line', 'You flagged 1 line']);
  });

  it('a run that stopped for a missing input names it and needs the person', () => {
    const v = summariseRun({ status: 'needs_input', state: { inputs: { ...inputs, 'Cash ledger': false }, missingRequired: ['Cash ledger'], needs: { kind: 'inputs', missing: ['Cash ledger'] } } }, 4);
    expect(v.outcome).toBe('wait');
    expect(v.result).toBe('Stopped and asked for the Cash ledger');
    expect(v.inputs).toEqual([3, 4, 'Missing: Cash ledger']);
  });

  it('a run held by an input rule says the rule is holding it, not that Tend asked', () => {
    const v = summariseRun({ status: 'needs_input', state: { needs: { kind: 'inputs', missing: ['EUR statement'], rule: 'Wait until 07:30 for every account\u2019s statement' } } }, 4);
    expect(v.outcome).toBe('wait');
    expect(v.result).toBe('Held by your input rule until the EUR statement arrives');
    // Mike runs Sarah's Daily cash breaks: the rule is hers.
    expect(summariseRun({ status: 'needs_input', state: { needs: { kind: 'inputs', missing: ['EUR statement'], rule: 'Wait until 07:30' } } }, 4, 'Sarah').result).toBe('Held by Sarah\u2019s input rule until the EUR statement arrives');
  });

  it('Today says a held or stopped run waits for a document, and only the statement\u2019s questions wait on her', () => {
    expect(progressNote('needs_input', { needs: { kind: 'inputs', missing: ['EUR statement'], rule: 'Wait until 07:30' } })).toBe('Held by an input rule until the EUR statement arrives. Run it again once it\u2019s in.');
    expect(progressNote('needs_input', { needs: { kind: 'inputs', missing: ['EUR statement', 'USD statement'] } })).toBe('Stopped until the EUR statement and USD statement arrive. Run it again once they\u2019re in.');
    expect(progressNote('needs_input', { needs: { kind: 'inputs', missing: ['Cash ledger'] } })).toBe('Started. Tend needs an answer from you to carry on.');
    expect(progressNote('needs_input', {})).toBe('Started. Tend needs an answer from you to carry on.');
  });

  it('a failed run is an open problem', () => {
    expect(summariseRun({ status: 'failed', state: {} }, 4).outcome).toBe('issue');
  });
});
