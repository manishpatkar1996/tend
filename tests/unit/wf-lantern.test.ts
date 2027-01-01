import { describe, it, expect } from 'vitest';
import { workflowLantern, type WfLanternInput } from '@/lib/wf-lantern';

const base: WfLanternInput = {
  workflow: { id: 'pos', name: 'Position breaks' },
  runs: [], answers: [], openSuggestions: 0, suggestedRule: null, gap: null,
  skillLink: { label: 'What Match position breaks is good at, and not for', href: '/skills/match-position-breaks' },
  coverage: [1, 5], period: 'this week', ranBefore: false,
};
const run = (outcome: string, extra: Partial<WfLanternInput['runs'][number]> = {}) => ({ title: 'Northbridge statement', when: 'Monday', outcome, result: 'Reviewed: 9 matched', why: '', cat: null, chatId: null, ...extra });
const labels = (i: Partial<WfLanternInput>) => workflowLantern({ ...base, ...i }).todo.map((t) => t.label);

describe('Lantern on a workflow page', () => {
  it('before the first run, offers Run it now and what it learned', () => {
    const l = workflowLantern(base);
    expect(l).toMatchObject({ head: 'Before the first run', dot: false, happened: 'Position breaks hasn\u2019t run yet. Its first run stops at the end for your review.' });
    expect(l.todo.map((t) => t.label)).toEqual(['Run it now', 'See what it learned']);
    expect(l.learn.map((t) => t.label)).toEqual(['Inputs and rules for this workflow', 'What Match position breaks is good at, and not for']);
  });

  it('nothing stuck with an open suggestion: says so and offers Review in place of See what it learned', () => {
    const l = workflowLantern({ ...base, ranBefore: true, openSuggestions: 1 });
    expect(l.head).toBe('Nothing is stuck');
    expect(l.happened).toBe('Position breaks ran this week with no open problems: 1 of 5 done with Tend. Its runs show here from the next one. 1 suggestion waits for your review.');
    expect(l.todo).toEqual([{ label: 'Run it now', href: '/chat?workflow=pos' }, { label: 'Review 1 suggestion', href: '/workflows/pos?tab=improve' }]);
    expect(workflowLantern({ ...base, runs: [run('good')], openSuggestions: 2 }).happened).toBe('Position breaks ran once recently with no open problems. 1 of 5 done with Tend this week. 2 suggestions wait for your review.');
  });

  it('an open problem comes first, with the runs and any suggestion', () => {
    const l = workflowLantern({ ...base, runs: [run('wait'), run('issue', { title: 'Halden statement, Thursday', why: 'an FX fee was called timing' })], openSuggestions: 1 });
    expect(l).toMatchObject({ head: 'Something needs you here', dot: true, happened: 'Halden statement, Thursday: an FX fee was called timing' });
    expect(l.todo.map((t) => t.label)).toEqual(['See the runs', 'Review 1 suggestion']);
  });

  it('runs and matches waiting for her: opens the chat or Today', () => {
    const l = workflowLantern({ ...base, runs: [run('wait', { chatId: 'c1' })], answers: [{ title: 'Halden match', result: 'Tend matched it on its own', chatId: null }] });
    expect(l).toMatchObject({ head: '2 runs are waiting for you', happened: 'Northbridge statement, Monday. Reviewed: 9 matched. 1 more on Today.' });
    expect(l.todo[0]).toEqual({ label: 'Open the chat', href: '/chat/c1' });
    const a = workflowLantern({ ...base, answers: [{ title: 'Halden match', result: 'Tend matched it on its own at 07:13: all matched', chatId: null }] });
    expect(a).toMatchObject({ head: 'A match is waiting for you', happened: 'Halden match. Tend matched it on its own at 07:13: all matched.' });
    expect(a.todo[0]).toEqual({ label: 'Review it on Today', href: '/' });
  });

  it('a step with no skill offers the skill, not Run it now, and still points at a suggestion', () => {
    const l = workflowLantern({ ...base, workflow: { id: 'lic', name: 'Corporate action breaks' }, gap: { at: 1, name: 'Match the booking' }, openSuggestions: 1 });
    expect(l.head).toBe('A step has no skill yet');
    expect(l.happened).toBe('Step 2, Match the booking, has no skill yet, so a run would stop there and ask for one. Forking Match and explain cash breaks covers most of it. 1 suggestion waits for your review.');
    expect(l.todo.map((t) => t.label)).toEqual(['Fork a skill for this step', 'Review 1 suggestion']);
    expect(labels({ gap: { at: 0, name: 'Read it' } })).toEqual(['Create a skill for this step']);
  });

  it('a learned fix or the 07:30 rule: nothing stuck, with the rule first', () => {
    const rule = 'Wait until 07:30 for the EUR statement: on Tuesday it arrived after the run started.';
    const l = workflowLantern({ ...base, runs: [run('fixed', { title: 'Halden statement, Tuesday', why: 'Now checks for an FX fee.' })], suggestedRule: rule });
    expect(l).toMatchObject({ head: 'Nothing is stuck', dot: true, why: rule, happened: 'No open problems. The last run that needed a fix: Halden statement, Tuesday. Now checks for an FX fee.' });
    expect(l.todo.map((t) => t.label)).toEqual(['Add the 07:30 input rule', 'See the runs']);
    expect(workflowLantern({ ...base, runs: [run('fixed')] }).dot).toBe(false);
  });
});
