import { describe, it, expect } from 'vitest';
import { buildActivity, runActivity, clock } from '@/lib/activity';

const at = (iso: string) => new Date(iso);

describe('twin activity', () => {
  it('describes runs by what happened', () => {
    expect(runActivity({ day: 0, startedAt: at('2026-12-28T12:00:00Z'), title: 'Brightline Consulting invoice', workflow: 'Vendor invoices', status: 'done', auto: false })).toBe('Ran Vendor invoices on Brightline Consulting invoice');
    expect(runActivity({ day: 3, startedAt: at('2026-12-28T12:00:00Z'), title: 'Kestrel Analytics invoice', workflow: 'Vendor invoices', status: 'waiting', auto: true })).toBe('Checked Kestrel Analytics invoice automatically. Waiting for your review');
    expect(runActivity({ day: 1, startedAt: at('2026-12-28T12:00:00Z'), title: 'Halyard Facilities invoice', workflow: 'Vendor invoices', status: 'needs_input', auto: false })).toContain('Waiting for an input from you');
  });

  it('puts this week newest first, nights after their day, history and seeded rows last', () => {
    const rows = buildActivity({
      runs: [
        { day: 0, startedAt: at('2026-12-28T13:00:00Z'), title: 'Brightline Consulting invoice', workflow: 'Vendor invoices', status: 'done', auto: false },
        { day: 1, startedAt: at('2026-12-28T13:05:00Z'), title: 'Halyard Facilities invoice', workflow: 'Vendor invoices', status: 'done', auto: false },
        { day: -1, startedAt: at('2026-12-28T12:00:00Z'), title: 'Old run', workflow: 'Vendor invoices', status: 'done', auto: false },
      ],
      nights: [{ day: 0, startedAt: at('2026-12-28T13:02:00Z'), suggestions: 0 }, { day: 1, startedAt: at('2026-12-28T13:10:00Z'), suggestions: 2 }],
      treasury: false,
      seeded: [['Mon', '07:40', 'Read 6 new emails', 'Outlook']],
    });
    expect(rows.map((r) => r[2])).toEqual([
      'Overnight run: 2 suggestions for you in Things to improve',
      'Ran Vendor invoices on Halyard Facilities invoice',
      'Overnight run: nothing to change for you',
      'Ran Vendor invoices on Brightline Consulting invoice',
      'Read 6 new emails',
    ]);
    expect(rows[1][0]).toBe('Tue');
    expect(rows[1][1]).toBe(clock(at('2026-12-28T13:05:00Z')));
  });
});
