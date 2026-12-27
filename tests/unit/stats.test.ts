import { describe, it, expect } from 'vitest';
import { skillStatus, coverage, health, impact, barHeight, type Week } from '@/lib/stats';

const none: Week = { statementRuns: 0, skillRuns: {} };
const sarahKit = ['nda', 'reply', 'summarize', 'email'];
const wfs = [
  { id: 'nda', name: 'Daily cash breaks', perWeek: 10, coverage: null, firstSkill: 'nda' },
  { id: 'stmt', name: 'Position breaks', perWeek: 5, coverage: [0, 5] as [number, number], firstSkill: 'markup' },
  { id: 'accr', name: 'Month-end cash tie-out', perWeek: 0, coverage: [0, 1] as [number, number], firstSkill: 'accrual' },
];

describe('skillStatus', () => {
  it('says the cash skill runs on its own once that is turned on', () => {
    expect(skillStatus('nda', { toolkit: sarahKit, autoRun: true, week: none })).toEqual(['On its own', 'auto']);
  });
  it('counts earlier runs plus this week', () => {
    expect(skillStatus('nda', { toolkit: sarahKit, autoRun: false, week: { statementRuns: 1, skillRuns: {} } })).toEqual(['Used 3 times this week', 'used']);
    expect(skillStatus('reply', { toolkit: sarahKit, autoRun: false, week: none })[0]).toBe('Used 3 times this week');
  });
  it('separates skills outside the toolkit from ones not tried yet', () => {
    expect(skillStatus('markup', { toolkit: sarahKit, autoRun: false, week: none })).toEqual(['Not in your toolkit yet', 'out']);
    expect(skillStatus('markup', { toolkit: [...sarahKit, 'markup'], autoRun: false, week: none })).toEqual(['Not tried yet', 'new']);
    expect(skillStatus('markup', { toolkit: [...sarahKit, 'markup'], autoRun: false, week: { statementRuns: 0, skillRuns: { markup: 1 } } })).toEqual(['Used 1 time this week', 'used']);
  });
});

describe('coverage and health', () => {
  it('counts statements done with Tend out of 10', () => {
    expect(coverage(wfs[0], none)).toEqual([6, 10]);
    expect(coverage(wfs[0], { statementRuns: 2, skillRuns: {} })).toEqual([8, 10]);
  });
  it('adds single-skill runs of the first skill, capped at the total', () => {
    expect(coverage(wfs[1], { statementRuns: 0, skillRuns: { markup: 9 } })).toEqual([5, 5]);
  });
  it('labels health from run outcomes', () => {
    expect(health(['good', 'issue', 'issue'])).toEqual({ cls: 'bad', label: '2 problems to look at' });
    expect(health(['good', 'fixed'])).toEqual({ cls: 'ok', label: 'Running well' });
    expect(health([])).toEqual({ cls: 'none', label: 'No runs yet' });
  });
});

describe('impact', () => {
  it('gives Sarah 2.9 hours on Monday before any runs', () => {
    const i = impact({ persona: 'sarah', day: 0, toolkit: sarahKit, autoRun: false, week: none, helped: 0, workflows: wfs });
    expect(i.hours).toBe(2.9);
    expect([i.done, i.total]).toEqual([14, 37]);
    expect([i.used, i.toolkitSize]).toEqual([4, 4]);
    expect(i.streak).toBe(4);
    expect(i.ahead).toBe(5);
    expect(i.days).toEqual([2.9]);
    expect(i.rows.map((r) => r[0])).toEqual(['Daily cash breaks', 'Position breaks']);
    expect(i.nextSkill).toBeNull();
  });
  it('grows with runs and days', () => {
    const i = impact({ persona: 'sarah', day: 2, toolkit: sarahKit, autoRun: false, week: { statementRuns: 2, skillRuns: { reply: 1 } }, helped: 3, workflows: wfs });
    expect(i.hours).toBe(4.8);
    expect(i.days).toEqual([1.1, 0.9, 2.8]);
    expect(i.helped).toBe(3);
  });
  it('suggests the first untried skill in the toolkit', () => {
    const i = impact({ persona: 'sarah', day: 0, toolkit: [...sarahKit, 'markup'], autoRun: false, week: none, helped: 0, workflows: wfs });
    expect(i.nextSkill).toBe('markup');
  });
  it('uses fixed sample numbers for Mike', () => {
    const i = impact({ persona: 'mike', day: 1, toolkit: [], autoRun: false, week: none, helped: 0, workflows: wfs });
    expect(i.hours).toBe(4.8);
    expect(i.helped).toBe(1);
    expect(i.rows).toHaveLength(2);
  });
  it('sizes day bars', () => {
    expect(barHeight(undefined)).toBe(4);
    expect(barHeight(3)).toBe(46);
    expect(barHeight(1.5)).toBe(27);
  });
});
