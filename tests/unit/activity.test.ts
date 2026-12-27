import { describe, it, expect } from 'vitest';
import { buildActivity, runActivity, clock } from '@/lib/activity';

const at = (iso: string) => new Date(iso);

describe('twin activity', () => {
  it('describes runs by what happened', () => {
    expect(runActivity({ day: 0, startedAt: at('2026-12-28T12:00:00Z'), title: 'Northbridge Custody statement', workflow: 'Daily cash breaks', status: 'done', auto: false })).toBe('Ran Daily cash breaks on Northbridge Custody statement');
    expect(runActivity({ day: 3, startedAt: at('2026-12-28T12:00:00Z'), title: 'Halden Prime statement, Thursday', workflow: 'Daily cash breaks', status: 'waiting', auto: true })).toBe('Matched Halden Prime statement, Thursday on its own. Waiting for your review');
    expect(runActivity({ day: 1, startedAt: at('2026-12-28T12:00:00Z'), title: 'Halden Prime statement', workflow: 'Daily cash breaks', status: 'needs_input', auto: false })).toContain('Waiting for an input from you');
  });

  it('puts this week newest first, nights after their day, history and seeded rows last', () => {
    const rows = buildActivity({
      runs: [
        { day: 0, startedAt: at('2026-12-28T13:00:00Z'), title: 'Northbridge Custody statement', workflow: 'Daily cash breaks', status: 'done', auto: false },
        { day: 1, startedAt: at('2026-12-28T13:05:00Z'), title: 'Halden Prime statement', workflow: 'Daily cash breaks', status: 'done', auto: false },
        { day: -1, startedAt: at('2026-12-28T12:00:00Z'), title: 'Old run', workflow: 'Daily cash breaks', status: 'done', auto: false },
      ],
      nights: [{ day: 0, startedAt: at('2026-12-28T13:02:00Z'), suggestions: 0 }, { day: 1, startedAt: at('2026-12-28T13:10:00Z'), suggestions: 2 }],
      treasury: false,
      seeded: [['Mon', '07:40', 'Read 6 new emails', 'Outlook']],
    });
    expect(rows.map((r) => r[2])).toEqual([
      'Learned from the day: 2 suggestions for you in What Tend learned',
      'Ran Daily cash breaks on Halden Prime statement',
      'Learned from the day: nothing to change for you',
      'Ran Daily cash breaks on Northbridge Custody statement',
      'Read 6 new emails',
    ]);
    expect(rows[1][0]).toBe('Tue');
    expect(rows[1][1]).toBe(clock(at('2026-12-28T13:05:00Z')));
  });
});
