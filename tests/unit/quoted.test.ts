import { describe, it, expect } from 'vitest';
import { quoted } from '@/lib/format';

// Today's notes and Chase quote an item's title; a title that already quotes someone isn't wrapped again.
describe('quoted', () => {
  it('wraps a plain title', () => expect(quoted('Break over $1M on Fund B')).toBe('\u201cBreak over $1M on Fund B\u201d'));
  it('leaves a title that quotes someone as it is', () => expect(quoted('Priya: \u201cDid yesterday\u2019s Halden FX trade settle?\u201d')).toBe('Priya: \u201cDid yesterday\u2019s Halden FX trade settle?\u201d'));
});
