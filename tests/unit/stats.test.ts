import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { skillStatus, coverage, health, share, plural, lanternOpensLine, lanternActionsLine, howToTopicRows, howToTopicLabel, lanternByHandNote, liveRuns, runStanding, skillAnswers, taskHasSkill, feedbackNotYesLine, chatRepliesLine, RUN_FEEDBACK_QUESTION, type Week } from '@/lib/stats';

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
  it('adds runs of the workflow itself (the Larch split in Corporate action breaks)', () => {
    const lic = { id: 'lic', perWeek: 0, coverage: [0, 2] as [number, number], firstSkill: 'license' };
    expect(coverage(lic, none)).toEqual([0, 2]);
    expect(coverage(lic, { statementRuns: 0, skillRuns: {}, workflowRuns: { lic: 1 } })).toEqual([1, 2]);
    expect(coverage(wfs[2], { statementRuns: 0, skillRuns: {}, workflowRuns: { lic: 1 } })).toEqual([0, 1]);
  });
  it('labels health from run outcomes', () => {
    expect(health(['good', 'issue', 'issue'])).toEqual({ cls: 'bad', label: '2 problems to look at' });
    expect(health(['good', 'fixed'])).toEqual({ cls: 'ok', label: 'Running well' });
    expect(health([])).toEqual({ cls: 'none', label: 'No runs yet' });
  });
});

describe('share (Adoption rates)', () => {
  it('shows a dash when there is nothing to count', () => {
    expect(share(0, 0)).toEqual({ big: '\u2014', of: '' });
  });
  it('shows counts, not a percentage, under 5', () => {
    expect(share(1, 1)).toEqual({ big: '1 of 1', of: '' });
    expect(share(2, 4)).toEqual({ big: '2 of 4', of: '' });
  });
  it('shows a percentage with its denominator from 5', () => {
    expect(share(4, 5)).toEqual({ big: '80%', of: '4 of 5' });
    expect(share(2, 3 * 3)).toEqual({ big: '22%', of: '2 of 9' });
  });
  it('plural', () => {
    expect(plural(1, 'how-to question')).toBe('1 how-to question');
    expect(plural(0, 'answer')).toBe('0 answers');
    expect(plural(2, 'stuck run')).toBe('2 stuck runs');
  });
});

describe('Lantern on Adoption', () => {
  it('lists opens so the parts add up to the total', () => {
    expect(lanternOpensLine({})).toBe('0 stuck runs, 0 how-to questions');
    expect(lanternOpensLine({ asked: 2, how_to: 1, missing_input: 1 })).toBe('1 stuck run, 1 how-to question, 2 opened by hand');
    expect(lanternOpensLine({ missing_input: 1, stopped_input: 1 })).toBe('2 stuck runs, 0 how-to questions');
  });
  it('names the actions people took, forks and matches included', () => {
    expect(lanternActionsLine({})).toMatch(/^None yet\./);
    expect(lanternActionsLine({ fork: 1, match: 1 })).toBe('1 skill forked, 1 match run');
    expect(lanternActionsLine({ query: 1, draft: 1, rule: 1, ask: 3 })).toBe('2 queries drafted, 1 rule added, 3 questions asked');
  });
  it('names each how-to topic by what was asked, most asked first, with how often its answer helped', () => {
    expect(howToTopicRows({ rules: 1, improve: 3, share: 6 }, { improve: { yes: 1, no: 1 }, share: { yes: 4, no: 2 } })).toEqual([
      { label: 'Sharing a skill', v: 6, note: 'Helped 67% (4 of 6)' },
      { label: 'Correcting a result', v: 3, note: 'Helped 1 of 2' },
      { label: 'Input rules', v: 1, note: 'No answers to \u201cDid this help?\u201d yet' },
    ]);
  });
  it('has a name for every topic Lantern answers', () => {
    const src = readFileSync(join(import.meta.dirname, '../../src/lib/chat/service.ts'), 'utf8');
    const ids = [...new Set([...src.matchAll(/(?:\(\) => \(|return )\{ topic: '(\w+)'/g)].map((m) => m[1]))];
    expect(ids.length).toBeGreaterThanOrEqual(9);
    // A state Lantern answers from (a stuck run's panel) is named where opens by hand are counted.
    const named = (id: string) => howToTopicLabel(id) !== id.charAt(0).toUpperCase() + id.slice(1) || !lanternByHandNote({ [id]: 1 }).includes('not recorded');
    for (const id of ids) expect(named(id), id).toBe(true);
  });
});

describe('liveRuns (Adoption live numbers)', () => {
  it('leaves runs waiting for review or stopped out of the accept rate', () => {
    const rows = [
      { id: 1, status: 'waiting', state: { waitingFor: { kind: 'ok' } } }, // accepted, draft waiting for OK
      { id: 2, status: 'waiting', state: { waitingFor: { kind: 'review' } } }, // matched, not reviewed yet
      { id: 3, status: 'needs_input', state: {} }, // held by a rule
      { id: 4, status: 'done', state: {} }, // accepted and finished
      { id: 5, status: 'failed', state: {} }, // failed before review
    ];
    expect(liveRuns(rows, [1, 4, null])).toEqual({ runs: 5, reviewed: 2, accepted: 2, waitingReview: 1, stopped: 2 });
  });
  it('counts a single skill\u2019s answers, which are not runs: Accept, Not right, and the rest still waiting', () => {
    const cards = [
      { key: 'ndaSable', skillId: 'nda', ok: true, taskId: 'rd-kes-thu' }, // a match Tend made on its own, accepted
      { key: 'ndaClean', skillId: 'nda', ok: false, wrong: true, taskId: 'rd-sab' }, // marked not right
      { key: 'markup', skillId: 'markup', ok: false, taskId: 'in-bw' }, // opened, not answered yet
      { key: 'lanternQuery', skillId: 'email', ok: false }, // a draft from Lantern, not answered yet
    ];
    expect(skillAnswers(cards)).toEqual({ accepted: 1, notRight: 1, decided: 2, waiting: 2 });
    expect(skillAnswers([])).toEqual({ accepted: 0, notRight: 0, decided: 0, waiting: 0 });
  });
  it('counts a run that failed after Accept as reviewed', () => {
    expect(liveRuns([{ id: 7, status: 'failed', state: null }], [7])).toEqual({ runs: 1, reviewed: 1, accepted: 1, waitingReview: 0, stopped: 0 });
  });
  it('reads where a run stands', () => {
    expect(runStanding('running', null)).toBe('waiting_review');
    expect(runStanding('waiting', { waitingFor: { kind: 'review' } })).toBe('waiting_review');
    expect(runStanding('needs_input', null)).toBe('stopped');
    expect(runStanding('done', null)).toBe('reviewed');
  });
});

describe('taskHasSkill (Home: what Tend is ready for)', () => {
  const first = (id: string) => ({ nda: 'nda', lic: 'license', gap: null } as Record<string, string | null>)[id];
  it('a task with its own skill is ready while that skill exists', () => {
    expect(taskHasSkill({ skillId: 'pay', workflowId: null }, new Set(['pay']), first)).toBe(true);
    expect(taskHasSkill({ skillId: 'pay', workflowId: null }, new Set(), first)).toBe(false);
  });
  it('a workflow task is ready only once its first skill exists (the corporate action before and after the fork)', () => {
    expect(taskHasSkill({ skillId: null, workflowId: 'nda' }, new Set(['nda']), first)).toBe(true);
    expect(taskHasSkill({ skillId: null, workflowId: 'lic' }, new Set(['nda']), first)).toBe(false);
    expect(taskHasSkill({ skillId: null, workflowId: 'lic' }, new Set(['nda', 'license']), first)).toBe(true);
    expect(taskHasSkill({ skillId: null, workflowId: 'gap' }, new Set(['nda']), first)).toBe(false);
  });
  it('no workflow and no skill is not ready; an unknown workflow keeps the benefit of the doubt', () => {
    expect(taskHasSkill({ skillId: null, workflowId: null }, new Set(['nda']), first)).toBe(false);
    expect(taskHasSkill({ skillId: null, workflowId: 'someone-elses' }, new Set(), first)).toBe(true);
  });
});

describe('chatRepliesLine (Adoption: the live chat figure says only what was measured)', () => {
  it('says nothing about the cache when no reply reported a cache figure (mock replies)', () => {
    expect(chatRepliesLine([])).toBe('chat answers');
    expect(chatRepliesLine([{ inputTokens: 1200, cacheRead: null }])).toBe('chat answer');
    expect(chatRepliesLine([{ inputTokens: 1200, cacheRead: null }, { inputTokens: 900 }])).toBe('chat answers');
  });
  it('gives the cached share when replies report it, a true 0% included', () => {
    expect(chatRepliesLine([{ inputTokens: 1000, cacheRead: 0 }])).toBe('chat answer, 0% of input read from cache');
    expect(chatRepliesLine([{ inputTokens: 1000, cacheRead: 600 }, { inputTokens: 1000, cacheRead: 200 }])).toBe('chat answers, 40% of input read from cache');
  });
  it('counts the share only over the replies that reported it, and says so', () => {
    expect(chatRepliesLine([{ inputTokens: 1000, cacheRead: 500 }, { inputTokens: 4000, cacheRead: null }])).toBe('chat answers; 50% of input read from cache in the 1 that reported it');
  });
});

describe('feedbackNotYesLine (Adoption: what the answers that weren\u2019t Yes said)', () => {
  it('says nothing when every answer was Yes, or there were none', () => {
    expect(feedbackNotYesLine([])).toBe('');
    expect(feedbackNotYesLine([{ answer: 'yes', cause: null }])).toBe('');
  });
  it('splits Partly from No and gives each reason, most first, adding up to them', () => {
    expect(feedbackNotYesLine([{ answer: 'yes', cause: null }, { answer: 'partly', cause: 'wrong_answer' }])).toBe('1 said Partly. Why: wrong answer (1)');
    expect(feedbackNotYesLine([
      { answer: 'partly', cause: 'missing_input' }, { answer: 'no', cause: 'wrong_answer' }, { answer: 'no', cause: 'wrong_answer' }, { answer: 'partly', cause: null },
    ])).toBe('2 said Partly, 2 said No. Why: wrong answer (2), missing input (1), other (1)');
  });
  it('quotes the question the chat\u2019s feedback bar asks, not one nobody sees', () => {
    const chat = readFileSync(join(process.cwd(), 'src/components/chat-client.tsx'), 'utf8');
    const adoption = readFileSync(join(process.cwd(), 'src/components/adoption-client.tsx'), 'utf8');
    expect(chat).toContain('{RUN_FEEDBACK_QUESTION}');
    expect(adoption).toContain('{RUN_FEEDBACK_QUESTION}');
    expect(adoption).not.toContain('Was this right');
    expect(RUN_FEEDBACK_QUESTION).toBe('Did this run do what you needed?');
  });
});
