import { describe, it, expect } from 'vitest';
import { wfPath, skillPath, wfId, skillId, canonical } from '@/lib/slugs';

describe('readable addresses', () => {
  it('names workflows and skills by what people see', () => {
    expect(wfPath('nda')).toBe('/workflows/daily-cash-breaks');
    expect(wfPath('nda', '?tab=settings')).toBe('/workflows/daily-cash-breaks?tab=settings');
    expect(skillPath('license')).toBe('/skills/match-corporate-action-breaks');
    expect(skillPath('nda')).toBe('/skills/match-and-explain-cash-breaks');
  });
  it('reads both the new and the old addresses back to the same id', () => {
    expect(wfId('daily-cash-breaks')).toBe('nda');
    expect(wfId('nda')).toBe('nda');
    expect(skillId('draft-a-custodian-query')).toBe('reply');
    expect(skillId('new-skill-123')).toBe('new-skill-123');
  });
  it('moves old id addresses to the readable one', () => {
    expect(canonical('/workflows/nda')).toBe('/workflows/daily-cash-breaks');
    expect(canonical('/skills/license')).toBe('/skills/match-corporate-action-breaks');
    expect(canonical('/workflows/daily-cash-breaks')).toBeNull();
    expect(canonical('/workflows/new')).toBeNull();
    expect(canonical('/workflows')).toBeNull();
  });
});
